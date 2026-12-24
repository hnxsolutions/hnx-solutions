import "server-only";

import { connectToDatabase } from "@/lib/mongodb";
import { ChatEvent } from "@/models/ChatEvent";
import { redactQuestion } from "@/lib/chat/redact";

/**
 * Recording what the assistant was asked.
 *
 * Two rules shape everything here.
 *
 * It must never affect the visitor. The reply is already decided by the time
 * this runs; a slow or broken database must not delay it or turn a good
 * answer into an error. So nothing here is awaited on the request path and
 * every failure is swallowed after a line in the log.
 *
 * It must not become a second copy of people's personal details. The guided
 * flow asks for a name, an email and a phone number, and those belong on the
 * lead, once. Turns taken while a contact detail was being asked for are
 * stored with no text at all, and whatever text is stored is redacted first,
 * because someone can always volunteer an address nobody asked for.
 */

export type TurnRecord = {
  sessionId: string;
  question: string;
  answeredBy: "site" | "bot" | "flow" | "error";
  topic?: string;
  unresolved: boolean;
  leadCaptured: boolean;
  /** The visitor was being asked for a name, email or phone this turn. */
  isContactDetail: boolean;
};

export async function recordChatTurn(
  turn: TurnRecord & { durationMs: number },
): Promise<void> {
  try {
    await connectToDatabase();

    await ChatEvent.create({
      sessionId: turn.sessionId || "unknown",
      // A reply to "please share your name" is the name. Keep the shape of
      // the turn, drop the words.
      question: turn.isContactDetail ? "" : redactQuestion(turn.question),
      answeredBy: turn.answeredBy,
      topic: turn.topic || undefined,
      unresolved: turn.unresolved,
      leadCaptured: turn.leadCaptured,
      durationMs: turn.durationMs,
      createdAt: new Date(),
    });
  } catch (error) {
    console.warn("Chat turn not recorded", {
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}
