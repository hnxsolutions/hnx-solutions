import { SITE_NAME, SITE_URL } from "@/lib/seo";

/**
 * The notification emails sent when someone fills in a form.
 *
 * Written as tables with inline styles on purpose. Gmail, Outlook and most
 * mobile clients strip <style> blocks and ignore flexbox and grid, so a layout
 * that looks right in a browser preview routinely collapses in an inbox. The
 * markup below is deliberately old-fashioned because that is what survives.
 *
 * Every email also carries a plain-text part. Some clients show it, some people
 * prefer it, and spam filters treat an HTML-only message with more suspicion.
 */

const BRAND = {
  ink: "#0f214f",
  accent: "#0891b2",
  link: "#145cb7",
  muted: "#66728f",
  line: "#e3e8f0",
  bg: "#f5f7fb",
};

export interface LeadFields {
  name: string;
  email: string;
  message: string;
  projectType?: string;
  budget?: string;
  phone?: string;
  company?: string;
}

export interface LeadEmailInput extends LeadFields {
  /** Which form it came from, e.g. "Contact page" — shown in the subject. */
  source: string;
  /**
   * The chat, when the lead came from the assistant.
   *
   * The form fields say who enquired; this says what they actually asked,
   * which is what tells you whether the lead is worth chasing and what to
   * open the reply with.
   */
  conversation?: { role: string; content: string }[];
  /** Mongo id or similar, so an email can be traced back to a record. */
  reference?: string;
  submittedAt?: Date;
}

/** Escape anything that came from a form before it goes into HTML. */
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatWhen(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function row(label: string, value: string, isLink?: "email" | "tel"): string {
  const inner =
    isLink === "email"
      ? `<a href="mailto:${esc(value)}" style="color:${BRAND.link};text-decoration:none;">${esc(value)}</a>`
      : isLink === "tel"
        ? `<a href="tel:${esc(value)}" style="color:${BRAND.link};text-decoration:none;">${esc(value)}</a>`
        : esc(value);
  return `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid ${BRAND.line};width:140px;vertical-align:top;
                 font:600 13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.muted};">
        ${esc(label)}
      </td>
      <td style="padding:10px 0;border-bottom:1px solid ${BRAND.line};
                 font:400 14px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.ink};">
        ${inner}
      </td>
    </tr>`;
}

/** How much of a chat to put in an email: enough to judge the lead, not the lot. */
const CONVERSATION_TURNS = 20;
const CONVERSATION_CHARS = 500;

type Turn = { who: "them" | "assistant"; text: string };

function readableTurns(conversation: LeadEmailInput["conversation"]): Turn[] {
  if (!Array.isArray(conversation)) return [];

  return conversation
    .filter((turn) => typeof turn?.content === "string" && turn.content.trim())
    .slice(-CONVERSATION_TURNS)
    .map((turn) => ({
      who: turn.role === "user" ? ("them" as const) : ("assistant" as const),
      text:
        turn.content.trim().length > CONVERSATION_CHARS
          ? `${turn.content.trim().slice(0, CONVERSATION_CHARS)}…`
          : turn.content.trim(),
    }));
}

/** The visitor's own words, for the preheader and the summary line. */
function firstQuestion(conversation: LeadEmailInput["conversation"]): string {
  return readableTurns(conversation).find((turn) => turn.who === "them")?.text ?? "";
}

function conversationHtml(conversation: LeadEmailInput["conversation"]): string {
  const turns = readableTurns(conversation);
  if (turns.length === 0) return "";

  const bubbles = turns
    .map((turn) => {
      const them = turn.who === "them";
      return `<tr><td style="padding:0 0 10px;">
            <div style="font:700 11px/1.4 -apple-system,Segoe UI,Roboto,Arial,sans-serif;
                        letter-spacing:.04em;text-transform:uppercase;
                        color:${them ? BRAND.accent : BRAND.muted};margin-bottom:3px;">
              ${them ? "They asked" : "Assistant"}
            </div>
            <div style="font:${them ? "600" : "400"} 14px/1.65 -apple-system,Segoe UI,Roboto,Arial,sans-serif;
                        color:${them ? BRAND.ink : BRAND.muted};white-space:pre-wrap;word-break:break-word;">
${esc(turn.text)}
            </div>
          </td></tr>`;
    })
    .join("");

  return `<tr><td style="padding:22px 28px 0;">
          <div style="font:600 13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.muted};margin-bottom:10px;">
            The conversation
          </div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                 style="border:1px solid ${BRAND.line};border-radius:10px;padding:14px 16px 4px;">
            ${bubbles}
          </table>
        </td></tr>`;
}

function conversationText(conversation: LeadEmailInput["conversation"]): string[] {
  const turns = readableTurns(conversation);
  if (turns.length === 0) return [];

  return [
    "",
    "The conversation:",
    "",
    ...turns
      .flatMap((turn) => [
        `${turn.who === "them" ? "They asked" : "Assistant"}: ${turn.text}`,
        "",
      ])
      // the caller adds its own blank line after this block
      .slice(0, -1),
  ];
}

export function leadSubject(input: LeadEmailInput): string {
  const who = input.name?.trim() || input.email;
  const what = input.projectType?.trim();
  return what
    ? `New enquiry: ${who} — ${what}`
    : `New enquiry: ${who}`;
}

export function leadHtml(input: LeadEmailInput): string {
  const when = formatWhen(input.submittedAt ?? new Date());
  const rows = [
    row("Name", input.name, undefined),
    row("Email", input.email, "email"),
    input.phone ? row("Phone", input.phone, "tel") : "",
    input.company ? row("Company", input.company) : "",
    input.projectType ? row("Project type", input.projectType) : "",
    input.budget ? row("Budget", input.budget) : "",
    row("Source", input.source),
    row("Received", when),
  ]
    .filter(Boolean)
    .join("");

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(leadSubject(input))}</title></head>
<body style="margin:0;padding:0;background:${BRAND.bg};">
  <!-- preheader: the grey line inboxes show next to the subject -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
    ${esc((firstQuestion(input.conversation) || input.message).slice(0, 120))}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
         style="background:${BRAND.bg};padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;
                    border:1px solid ${BRAND.line};">

        <tr><td style="background:${BRAND.ink};padding:20px 28px;">
          <div style="font:800 17px/1.3 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#ffffff;">
            ${esc(SITE_NAME)}
          </div>
          <div style="font:500 13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#9fb3d9;margin-top:3px;">
            New website enquiry
          </div>
        </td></tr>

        <tr><td style="padding:26px 28px 6px;">
          <div style="font:700 19px/1.35 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.ink};">
            ${esc(input.name?.trim() || "Someone")} got in touch
          </div>
          <div style="font:400 14px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.muted};margin-top:6px;">
            Reply to this email to answer them directly.
          </div>
        </td></tr>

        <tr><td style="padding:14px 28px 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
        </td></tr>

        <tr><td style="padding:22px 28px 0;">
          <div style="font:600 13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.muted};margin-bottom:8px;">
            Message
          </div>
          <div style="border-left:3px solid ${BRAND.accent};background:${BRAND.bg};border-radius:0 8px 8px 0;
                      padding:14px 16px;font:400 14px/1.7 -apple-system,Segoe UI,Roboto,Arial,sans-serif;
                      color:${BRAND.ink};white-space:pre-wrap;word-break:break-word;">
${esc(input.message)}
          </div>
        </td></tr>

        ${conversationHtml(input.conversation)}

        <tr><td style="padding:24px 28px 28px;">
          <a href="mailto:${esc(input.email)}?subject=${encodeURIComponent("Re: your enquiry to " + SITE_NAME)}"
             style="display:inline-block;background:${BRAND.accent};color:#ffffff;text-decoration:none;
                    padding:12px 22px;border-radius:9px;
                    font:700 14px/1 -apple-system,Segoe UI,Roboto,Arial,sans-serif;">
            Reply to ${esc(input.name?.trim() || "them")}
          </a>
        </td></tr>

        <tr><td style="border-top:1px solid ${BRAND.line};padding:16px 28px;
                       font:400 12px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:${BRAND.muted};">
          Sent automatically by <a href="${SITE_URL}" style="color:${BRAND.link};text-decoration:none;">${esc(SITE_NAME)}</a>${
            input.reference ? ` · ref ${esc(input.reference)}` : ""
          }
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function leadText(input: LeadEmailInput): string {
  const when = formatWhen(input.submittedAt ?? new Date());
  // null drops a field that is not set; "" is a blank line that stays, so the
  // parts of the message keep some air between them.
  const lines: (string | null)[] = [
    `New enquiry — ${SITE_NAME}`,
    "",
    `Name:     ${input.name}`,
    `Email:    ${input.email}`,
    input.phone ? `Phone:    ${input.phone}` : null,
    input.company ? `Company:  ${input.company}` : null,
    input.projectType ? `Project:  ${input.projectType}` : null,
    input.budget ? `Budget:   ${input.budget}` : null,
    `Source:   ${input.source}`,
    `Received: ${when}`,
    "",
    "Message:",
    input.message,
    ...conversationText(input.conversation),
    "",
    input.reference ? `Reference: ${input.reference}` : null,
    `Reply to this email to answer ${input.name || "them"} directly.`,
  ];
  return lines.filter((line) => line !== null).join("\n");
}
