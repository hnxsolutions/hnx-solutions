import { CHAT_KNOWLEDGE } from "@/data/chat-knowledge";

export type ServiceName = keyof typeof CHAT_KNOWLEDGE.services;
export type ServiceConfig = (typeof CHAT_KNOWLEDGE.services)[ServiceName];

type ServiceScore = {
  service: ServiceName;
  score: number;
  strong: number;
  matchedKeywords: string[];
};

export function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\w\s&/+.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string) {
  return normalizeText(text).split(" ").filter(Boolean);
}

function getPrefix(word: string, length: number) {
  return word.slice(0, length);
}

function getBigrams(word: string) {
  const clean = word.trim();
  const grams: string[] = [];

  for (let i = 0; i < clean.length - 1; i++) {
    grams.push(clean.slice(i, i + 2));
  }

  return grams;
}

function getTrigrams(word: string) {
  const clean = word.trim();
  const grams: string[] = [];

  for (let i = 0; i < clean.length - 2; i++) {
    grams.push(clean.slice(i, i + 3));
  }

  return grams;
}

function overlapScore(a: string[], b: string[]) {
  if (!a.length || !b.length) return 0;

  const bSet = new Set(b);
  let hits = 0;

  for (const item of a) {
    if (bSet.has(item)) hits++;
  }

  return hits;
}

/**
 * Scores a keyword two ways. `strong` counts evidence that the visitor
 * actually wrote the thing — the whole keyword, or a whole word of it.
 * `score` adds the character-level guesses on top, which are useful for
 * ranking two real candidates but mean nothing on their own.
 *
 * Keeping them apart matters because the guesses accumulate: every keyword of
 * every service contributes a point or two for a shared pair of letters, and
 * with enough keywords an input with no signal in it clears any flat
 * threshold. "kaise ho" was being read as AI & Automation that way.
 */
function scoreKeywordAgainstInput(
  input: string,
  inputTokens: string[],
  keyword: string
) {
  const normalizedKeyword = normalizeText(keyword);
  const keywordTokens = tokenize(normalizedKeyword);

  let strong = 0;
  let weak = 0;

  if (!normalizedKeyword) return { score: 0, strong: 0 };

  if (input === normalizedKeyword) {
    strong += 100;
  }

  if (input.includes(normalizedKeyword)) {
    strong += normalizedKeyword.length > 8 ? 35 : 25;
  }

  if (
    keywordTokens.length > 1 &&
    keywordTokens.every((token) => inputTokens.includes(token))
  ) {
    strong += 28;
  }

  for (const kToken of keywordTokens) {
    if (inputTokens.includes(kToken)) {
      strong += 12;
      continue;
    }

    for (const iToken of inputTokens) {
      if (iToken === kToken) {
        strong += 12;
        continue;
      }

      if (
        kToken.length >= 5 &&
        iToken.length >= 5 &&
        getPrefix(kToken, 3) === getPrefix(iToken, 3)
      ) {
        weak += 3;
      }

      if (
        kToken.length >= 6 &&
        iToken.length >= 6 &&
        kToken[0] === iToken[0] &&
        kToken.slice(1, 3) === iToken.slice(1, 3)
      ) {
        weak += 1;
      }

      const bi = overlapScore(getBigrams(kToken), getBigrams(iToken));
      const tri = overlapScore(getTrigrams(kToken), getTrigrams(iToken));

      if (tri >= 2) weak += 2;
      else if (bi >= 2) weak += 1;
    }
  }

  return { score: strong + weak, strong };
}

/**
 * Words as a reader would count them, for keyword matching.
 *
 * Punctuation at a word's edges is dropped so "thanks." still reads as
 * "thanks", while anything inside a word stays put and "ui/ux" or "node.js"
 * survive intact.
 */
function matchTokens(text: string): string[] {
  return normalizeText(text)
    .split(" ")
    .map((token) => token.replace(/^[.+/-]+|[.+/-]+$/g, ""))
    .filter(Boolean);
}

/**
 * Does the text use any of these keywords?
 *
 * A keyword has to match whole words — one, or a run of them in order — never
 * a fragment inside a longer word. It used to match on bare substrings, which
 * quietly broke a large class of ordinary questions: "yo" is a greeting
 * keyword, so every sentence containing "you" or "your" read as a greeting,
 * and "do you sign an NDA" was answered with "Hi! I'm the HNX assistant".
 * "sign" and "design" also matched the greeting "gn", "data" and "total"
 * matched the farewell "ta", and "email" matched the contact keyword "mail",
 * so an email-automation enquiry got a phone number instead of the service.
 *
 * The four lists this runs against — greetings, closing, abuse and contact —
 * spell out their own variants ("thanks", "thank you", "thankyou", "thx";
 * "finish", "finished"), so none of them needed the looser rule to begin with.
 */
export function matchIntent(text: string, keywords: readonly string[]) {
  const input = matchTokens(text);
  if (input.length === 0) return false;

  return keywords.some((keyword) => {
    const phrase = matchTokens(keyword);
    if (phrase.length === 0) return false;

    return input.some((_, start) =>
      phrase.every((word, offset) => input[start + offset] === word),
    );
  });
}

export function getServiceConfig(service?: string | null) {
  if (!service) return null;
  return CHAT_KNOWLEDGE.services[service as ServiceName] || null;
}

export function detectServiceFromKnowledge(inputText: string) {
  const input = normalizeText(inputText);
  const inputTokens = tokenize(input);

  const serviceEntries = Object.entries(
    CHAT_KNOWLEDGE.services
  ) as [ServiceName, ServiceConfig][];

  const results: ServiceScore[] = serviceEntries.map(([service, config]) => {
    let score = 0;
    let strong = 0;
    const matchedKeywords: string[] = [];

    for (const keyword of config.keywords) {
      const keywordScore = scoreKeywordAgainstInput(input, inputTokens, keyword);

      if (keywordScore.score > 0) {
        score += keywordScore.score;
        strong += keywordScore.strong;

        if (keywordScore.strong > 0) {
          matchedKeywords.push(keyword);
        }
      }
    }

    const nameScore = scoreKeywordAgainstInput(input, inputTokens, service);
    score += nameScore.score;
    strong += nameScore.strong;

    return {
      service,
      score,
      strong,
      matchedKeywords,
    };
  });

  results.sort((a, b) => b.score - a.score);

  const best = results[0];
  const second = results[1];

  // A service is only detected when a real word matched. Without the `strong`
  // floor the character-level guesses alone can carry an unrelated input over
  // the line.
  if (!best || best.strong < 12 || best.score < 12) {
    return {
      service: null as ServiceName | null,
      confidence: "low" as const,
      scores: results,
    };
  }

  if (second && best.score - second.score <= 6) {
    return {
      service: best.service,
      confidence: "medium" as const,
      scores: results,
    };
  }

  return {
    service: best.service,
    confidence: "high" as const,
    scores: results,
  };
}
export type SmallTalkName = keyof typeof CHAT_KNOWLEDGE.smallTalk;
export type SmallTalkConfig = (typeof CHAT_KNOWLEDGE.smallTalk)[SmallTalkName];

/**
 * Small talk is matched on the whole message for the short entries, because a
 * two-letter answer like "no" is a refusal on its own and part of "I know" in
 * a sentence. Longer phrases are allowed to match anywhere.
 */
export function matchSmallTalk(text: string): SmallTalkConfig | null {
  const input = normalizeText(text);
  if (!input) return null;

  const entries = Object.values(CHAT_KNOWLEDGE.smallTalk) as SmallTalkConfig[];

  for (const entry of entries) {
    if (entry.exact.some((phrase) => normalizeText(phrase) === input)) {
      return entry;
    }
  }

  for (const entry of entries) {
    if (
      entry.phrases.some((phrase) => {
        const normalized = normalizeText(phrase);
        return normalized.length >= 8 && input.includes(normalized);
      })
    ) {
      return entry;
    }
  }

  return null;
}
