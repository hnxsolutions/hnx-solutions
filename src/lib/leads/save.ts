import "server-only";

import { connectToDatabase } from "@/lib/mongodb";
import { ContactSubmission } from "@/models/ContactSubmission";
import { sendLeadNotification } from "@/lib/email/send";
import { sendContactLeadToSalesAgent } from "@/lib/salesAgent";

/**
 * The one place a lead is written down.
 *
 * Both entry points use it — the contact form and the chat assistant — so a
 * lead gets the same treatment whichever way it arrives: stored first, then
 * forwarded to the Sales Agent, then emailed to the team. Before this existed
 * the chat path saved nothing at all, and the two paths had drifted: only the
 * form reached the Sales Agent.
 *
 * Storing comes first and everything after it fails soft. Once the row is in
 * MongoDB the lead cannot be lost, so a mail outage or a Sales Agent timeout
 * is logged and the visitor still gets a normal reply. Failing their enquiry
 * because a notification could not go out would trade the lead for the alert
 * about it, which is the wrong way round.
 */

export type LeadSource = "contact_form" | "ai_chat";

export type SaveLeadInput = {
  name: string;
  email: string;
  phone?: string;
  projectType: string;
  budget?: string;
  message: string;
  source: LeadSource;
  /** Idempotency key. A repeat with the same key returns the stored lead. */
  submissionKey: string;
  ipAddress?: string;
  userAgent?: string;
  chatTranscript?: { role: string; content: string }[];
};

export type SavedLead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  projectType: string;
  budget: string;
  source: string;
  status: string;
};

export type SaveLeadResult =
  | { ok: true; duplicate: boolean; lead: SavedLead }
  | { ok: false; error: string };

function toSavedLead(doc: {
  _id: unknown;
  name: string;
  email: string;
  phone?: string;
  projectType: string;
  budget?: string;
  source: string;
  status: string;
}): SavedLead {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone ?? "",
    projectType: doc.projectType,
    budget: doc.budget ?? "",
    source: doc.source,
    status: doc.status,
  };
}

export async function saveLead(input: SaveLeadInput): Promise<SaveLeadResult> {
  try {
    await connectToDatabase();

    const existing = await ContactSubmission.findOne({
      submissionKey: input.submissionKey,
    });

    if (existing) {
      return { ok: true, duplicate: true, lead: toSavedLead(existing) };
    }

    const submission = await ContactSubmission.create({
      name: input.name,
      email: input.email,
      phone: input.phone || "",
      projectType: input.projectType,
      budget: input.budget || "",
      message: input.message,
      source: input.source,
      status: "new",
      submissionKey: input.submissionKey,
      ipAddress: input.ipAddress || "",
      userAgent: input.userAgent || "",
      chatTranscript: Array.isArray(input.chatTranscript) ? input.chatTranscript : [],
    });

    const reference = String(submission._id);
    // Matches the prefix the contact form has always sent, so the Sales Agent
    // can still tell the two entry points apart.
    const sourceExternalId =
      input.source === "ai_chat" ? `chat_${reference}` : `contact_${reference}`;

    const [salesAgentResult, emailResult] = await Promise.all([
      sendContactLeadToSalesAgent({
        source_external_id: sourceExternalId,
        name: input.name,
        email: input.email,
        projectType: input.projectType,
        budget: input.budget || undefined,
        message: input.message,
      }),
      sendLeadNotification({
        name: input.name,
        email: input.email,
        message: input.message,
        phone: input.phone || undefined,
        projectType: input.projectType,
        budget: input.budget || undefined,
        source: input.source === "ai_chat" ? "AI chat assistant" : "Contact form",
        // So the notification shows what the visitor actually asked, not just
        // the fields the flow collected.
        conversation: input.chatTranscript,
        reference,
        submittedAt: submission.createdAt ?? new Date(),
      }),
    ]);

    if (!salesAgentResult.ok) {
      console.warn("Lead not forwarded to the Sales Agent", {
        reference,
        source: input.source,
        skipped: salesAgentResult.skipped ?? false,
        status: "status" in salesAgentResult ? salesAgentResult.status : undefined,
        error: salesAgentResult.error,
      });
    }

    if (!emailResult.ok) {
      console.warn("Lead notification email not sent", {
        reference,
        source: input.source,
        skipped: emailResult.skipped ?? false,
        reason: "reason" in emailResult ? emailResult.reason : emailResult.error,
      });
    }

    return { ok: true, duplicate: false, lead: toSavedLead(submission) };
  } catch (error) {
    console.error("Failed to save lead", {
      source: input.source,
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, error: "Failed to save lead" };
  }
}
