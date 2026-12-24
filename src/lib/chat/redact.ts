/**
 * Taking personal details out of text before it is stored for analytics.
 *
 * Kept apart from the recorder, which is server-only, so this can be read and
 * tested on its own — a guard nobody can exercise is a guard nobody trusts.
 *
 * This is a safety net, not the main defence. The main defence is not storing
 * the text at all when the assistant was asking for a name, an email or a
 * phone number. This catches the other case: someone volunteering an address
 * or a number in the middle of an ordinary question.
 */

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
// Long digit runs: phone numbers, however they are spaced or punctuated.
const LONG_NUMBER = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const MAX_QUESTION_CHARS = 300;

export function redactQuestion(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(LONG_NUMBER, "[number]")
    .trim()
    .slice(0, MAX_QUESTION_CHARS);
}
