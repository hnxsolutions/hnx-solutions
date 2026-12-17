import "server-only";

import { Resend } from "resend";

import { SITE_NAME } from "@/lib/seo";
import { leadHtml, leadSubject, leadText, type LeadEmailInput } from "@/lib/email/templates";

/**
 * Lead notifications.
 *
 * Everything here fails soft. A form submission is already saved to MongoDB and
 * forwarded to the Sales Agent before this runs, so the lead is never lost if
 * the mail provider is down, rate-limits us, or has not been configured yet.
 * Breaking the visitor's form because an email could not go out would trade a
 * real lead for a notification, which is the wrong way round.
 *
 * Configuration lives entirely in the environment — this repository is public,
 * so no address and no key is written into the source:
 *
 *   RESEND_API_KEY        the provider key
 *   CONTACT_NOTIFY_EMAIL  where notifications go (comma-separated for several)
 *   CONTACT_FROM_EMAIL    optional sender; defaults to the verified domain
 *
 * With RESEND_API_KEY or CONTACT_NOTIFY_EMAIL unset, sending is skipped and
 * says so in the log. That is the correct behaviour in local development and in
 * a preview deployment, neither of which should be emailing anyone.
 */

export type SendResult =
  | { ok: true; id?: string }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped?: false; error: string };

function recipients(): string[] {
  return (process.env.CONTACT_NOTIFY_EMAIL ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function sender(): string {
  // A verified domain gives far better deliverability than a generic sender,
  // and makes the message look like it came from the business.
  const configured = process.env.CONTACT_FROM_EMAIL?.trim();
  return configured || `${SITE_NAME} <noreply@hnxsolutions.com>`;
}

export async function sendLeadNotification(input: LeadEmailInput): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = recipients();

  if (!key) return { ok: false, skipped: true, reason: "RESEND_API_KEY is not set" };
  if (to.length === 0) return { ok: false, skipped: true, reason: "CONTACT_NOTIFY_EMAIL is not set" };

  try {
    const resend = new Resend(key);
    const { data, error } = await resend.emails.send({
      from: sender(),
      to,
      subject: leadSubject(input),
      html: leadHtml(input),
      text: leadText(input),
      // The whole point: hitting Reply answers the person who filled the form,
      // not the no-reply sender.
      replyTo: input.email,
    });

    if (error) return { ok: false, error: error.message ?? String(error) };
    return { ok: true, id: data?.id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
