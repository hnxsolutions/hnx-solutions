import { Schema, model, models } from "mongoose";

/**
 * One row per turn of the chat assistant.
 *
 * Written so the team can see what visitors actually ask: which questions the
 * site answers itself, which fall through to the hosted bot, which get a
 * shrug, and how many conversations reach a lead. Nothing was recorded before
 * this, so every question anyone ever asked the assistant was lost the moment
 * it was answered.
 *
 * What is deliberately NOT stored: anything the visitor typed while being
 * asked for a name, email or phone. Contact details belong on the lead, once,
 * and have no business being copied into an analytics collection as well.
 * Whatever does get stored is run through a redactor first (see
 * src/lib/chat/analytics.ts) in case an address or number arrives unprompted.
 *
 * Rows expire. This is operational data for spotting gaps, not a permanent
 * record of what people said, and an unbounded log of visitor text is a
 * liability rather than an asset.
 */
export interface ChatEventDoc {
  sessionId: string;
  /** What they typed, redacted; empty when the turn was a contact detail. */
  question: string;
  /** Who answered: the site's own knowledge, the hosted bot, or the guided flow. */
  answeredBy: "site" | "bot" | "flow" | "error";
  /** The matched topic or service, when one was identified. */
  topic?: string;
  /** True when the reply was a fallback or a "which service?" shrug. */
  unresolved: boolean;
  /** True on the turn a lead was saved. */
  leadCaptured: boolean;
  /** How long the turn took, in milliseconds. */
  durationMs: number;
  createdAt: Date;
}

const chatEventSchema = new Schema<ChatEventDoc>(
  {
    sessionId: { type: String, required: true, index: true, trim: true },
    question: { type: String, required: false, default: "", trim: true, maxlength: 500 },
    answeredBy: {
      type: String,
      enum: ["site", "bot", "flow", "error"],
      required: true,
      index: true,
    },
    topic: { type: String, required: false, trim: true },
    unresolved: { type: Boolean, default: false, index: true },
    leadCaptured: { type: Boolean, default: false },
    durationMs: { type: Number, required: false, default: 0 },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

// 90 days, then MongoDB removes the row itself.
chatEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

export const ChatEvent =
  models.ChatEvent || model<ChatEventDoc>("ChatEvent", chatEventSchema);
