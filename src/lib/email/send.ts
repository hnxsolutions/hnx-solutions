import "server-only";

import nodemailer from "nodemailer";
import { Resend } from "resend";

import { SITE_NAME } from "@/lib/seo";
import { leadHtml, leadSubject, leadText, type LeadEmailInput } from "@/lib/email/templates";

/**
 * Lead notifications.
 *
 * Everything here fails soft. A lead is written to MongoDB before this runs,
 * so it is never lost if the mail route is down, blocked, or not configured
 * yet. Breaking a visitor's enquiry because a notification could not go out
 * would trade the lead for the alert about it, which is the wrong way round.
 *
 * Two ways out, chosen by whichever is configured — SMTP first, because that
 * is what this site uses:
 *
 *   SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD
 *   RESEND_API_KEY
 *
 * SMTP needs no third-party account and no DNS, which is why it was picked.
 * The trade-off is worth writing down: Vercel's own guidance is that SMTP
 * suits their execution model poorly, and Google blocks app-password traffic
 * from unfamiliar IP ranges — which is exactly what a serverless function
 * sends from. So the Resend path stays. If Gmail starts refusing, setting
 * RESEND_API_KEY switches routes with no code change; clearing the SMTP vars
 * makes the switch immediate rather than a fallback.
 *
 * Shared by both:
 *
 *   CONTACT_NOTIFY_EMAIL  where notifications go (comma-separated for several)
 *   CONTACT_FROM_EMAIL    optional sender
 *
 * With nothing configured, sending is skipped and says so in the log. That is
 * the right behaviour locally and in a preview deployment, neither of which
 * should be emailing anyone.
 */

export type SendResult =
  | { ok: true; id?: string; via: "smtp" | "resend" }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped?: false; error: string };

type Route = "smtp" | "resend" | null;

function smtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USERNAME?.trim();
  const pass = process.env.SMTP_PASSWORD;
  const port = Number(process.env.SMTP_PORT?.trim() || "587");

  if (!host || !user || !pass || !Number.isFinite(port)) return null;
  return { host, user, pass, port };
}

function chooseRoute(): Route {
  if (smtpConfig()) return "smtp";
  if (process.env.RESEND_API_KEY?.trim()) return "resend";
  return null;
}

function recipients(): string[] {
  return (process.env.CONTACT_NOTIFY_EMAIL ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function sender(route: Exclude<Route, null>): string {
  const configured = process.env.CONTACT_FROM_EMAIL?.trim();
  if (configured) return configured;

  // Gmail will not let a message claim a From it did not authenticate, so over
  // SMTP the sending account is the only honest sender. Resend sends from a
  // verified domain instead, which reads better to a recipient.
  if (route === "smtp") {
    const config = smtpConfig();
    return config ? `${SITE_NAME} <${config.user}>` : SITE_NAME;
  }

  return `${SITE_NAME} <noreply@hnxsolutions.com>`;
}

async function sendViaSmtp(
  input: LeadEmailInput,
  to: string[],
): Promise<SendResult> {
  const config = smtpConfig();
  if (!config) return { ok: false, skipped: true, reason: "SMTP is not configured" };

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    // 465 is TLS from the first byte; 587 upgrades with STARTTLS, which must
    // be insisted on rather than left to the server to offer.
    secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: { user: config.user, pass: config.pass },
    // A dead or blocked host should fail in seconds. Left to its own devices
    // the SMTP client waits long enough to burn the whole function budget and
    // the visitor's request times out with it.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  try {
    const info = await transporter.sendMail({
      from: sender("smtp"),
      to,
      subject: leadSubject(input),
      html: leadHtml(input),
      text: leadText(input),
      // The whole point: hitting Reply answers the person who enquired, not
      // the mailbox the notification was sent from.
      replyTo: input.email,
    });

    return { ok: true, id: info.messageId, via: "smtp" };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    transporter.close();
  }
}

async function sendViaResend(
  input: LeadEmailInput,
  to: string[],
): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { ok: false, skipped: true, reason: "RESEND_API_KEY is not set" };

  try {
    const resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from: sender("resend"),
      to,
      subject: leadSubject(input),
      html: leadHtml(input),
      text: leadText(input),
      replyTo: input.email,
    });

    if (error) return { ok: false, error: error.message ?? String(error) };
    return { ok: true, id: data?.id, via: "resend" };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function sendLeadNotification(input: LeadEmailInput): Promise<SendResult> {
  const route = chooseRoute();
  const to = recipients();

  if (!route) {
    return {
      ok: false,
      skipped: true,
      reason: "No mail route configured — set SMTP_* or RESEND_API_KEY",
    };
  }

  if (to.length === 0) {
    return { ok: false, skipped: true, reason: "CONTACT_NOTIFY_EMAIL is not set" };
  }

  return route === "smtp" ? sendViaSmtp(input, to) : sendViaResend(input, to);
}
