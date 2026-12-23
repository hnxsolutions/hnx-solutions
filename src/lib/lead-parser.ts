export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type LeadData = {
  projectType?: string;
  useCase?: string;
  budget?: string;
  name?: string;
  email?: string;
  phone?: string;
};

/**
 * Words that show up in what visitors type but never in their names. The
 * budget chips are the reason this exists: "Under ₹25k" is short, alphabetic
 * enough and arrives right where a name is expected, so it was being filed as
 * the lead's name and reaching the sales team that way. Digits and the rupee
 * sign rule out every bracket without listing them one by one; these words
 * cover the service chips and the stray "need help" replies.
 */
const NON_NAME_WORDS = [
  "budget",
  "website",
  "app",
  "crm",
  "saas",
  "devops",
  "cloud",
  "design",
  "seo",
  "automation",
  "development",
  "quote",
  "pricing",
  "custom",
  "need",
  "help",
];

export function looksLikePersonName(text: string) {
  const trimmed = text.trim();

  if (!trimmed) return false;
  if (trimmed.length < 2 || trimmed.length > 60) return false;
  if (trimmed.includes("@")) return false;
  if (/[\d₹]/.test(trimmed)) return false;
  if (trimmed.split(/\s+/).filter(Boolean).length > 4) return false;

  const lower = trimmed.toLowerCase();
  if (NON_NAME_WORDS.some((word) => lower.includes(word))) return false;

  return /^[a-zA-Z][a-zA-Z\s.'-]*$/.test(trimmed);
}

function extractEmail(text: string): string | undefined {
  const match = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match?.[0];
}

function extractPhone(text: string): string | undefined {
  const match = text.match(/(\+?\d[\d\s\-()]{7,}\d)/);
  return match?.[0]?.trim();
}

function extractName(text: string): string | undefined {
  const email = extractEmail(text);
  let clean = text;

  if (email) {
    clean = clean.replace(email, "").trim();
  }

  clean = clean
    .replace(/my name is/gi, "")
    .replace(/i am/gi, "")
    .replace(/i'm/gi, "")
    .replace(/and my email is/gi, "")
    .replace(/email is/gi, "")
    .replace(/mail is/gi, "")
    .replace(/[.,]/g, " ")
    .trim();

  const words = clean.split(/\s+/).filter(Boolean);

  if (words.length >= 1 && words.length <= 4) {
    const possibleName = words.join(" ").trim();

    if (looksLikePersonName(possibleName)) {
      return possibleName;
    }
  }

  return undefined;
}

function extractBudget(text: string): string | undefined {
  const lower = text.toLowerCase();

  const budgetPatterns = [
    /\b\d+\s?k\b/i,
    /\b\d+\s?(rs|inr|rupees)\b/i,
    /\bunder\s+\d+\s?k\b/i,
    /\baround\s+\d+\s?k\b/i,
    /\bbetween\s+\d+\s?k\s+and\s+\d+\s?k\b/i,
  ];

  if (budgetPatterns.some((pattern) => pattern.test(text)) || lower.includes("budget")) {
    return text.trim();
  }

  return undefined;
}

/**
 * Every name here has to be a key of CHAT_KNOWLEDGE.services, because the chat
 * route looks the result up with getServiceConfig to find the use-case
 * question and the pricing. This function used to answer with labels of its
 * own — "Website Development", "CRM Development", "AI Automation" — none of
 * which are keys, so the lookup returned nothing and a visitor asking about a
 * website was told "tell me what you want to build" by the very next message,
 * having just said it. "Software Development" and the separate ecommerce label
 * are gone for the same reason: there is no such service to configure, and
 * leaving the type unset lets the keyword matcher in chat-intent decide.
 */
function extractProjectType(text: string): string | undefined {
  const lower = text.toLowerCase();

  if (lower.includes("mobile app") || lower.includes("android app") || lower.includes("ios app") || /\bapp\b/.test(lower)) {
    return "Mobile App Development";
  }

  if (lower.includes("website") || lower.includes("web site") || lower.includes("web app")) {
    return "Web Development";
  }

  if (lower.includes("crm")) {
    return "Custom CRM Systems";
  }

  if (lower.includes("saas")) {
    return "SaaS Development";
  }

  if (lower.includes("ai automation") || lower.includes("automation")) {
    return "AI & Automation";
  }

  return undefined;
}

function extractUseCase(text: string): string | undefined {
  const lower = text.toLowerCase();

  const keywords = [
    "shop",
    "store",
    "clothing",
    "ngo",
    "restaurant",
    "school",
    "clinic",
    "hospital",
    "real estate",
    "salon",
    "gym",
    "agency",
    "business",
  ];

  if (keywords.some((k) => lower.includes(k))) {
    return text.trim();
  }

  return undefined;
}

/** Did the assistant's previous turn ask the visitor for their name? */
function followsANameQuestion(messages: ChatMessage[], index: number) {
  const previous = messages[index - 1];

  if (!previous || previous.role !== "assistant") return false;

  return previous.content.toLowerCase().includes("your name");
}

export function extractLeadDataFromMessages(messages: ChatMessage[]): LeadData {
  const lead: LeadData = {};

  messages.forEach((msg, index) => {
    if (msg.role !== "user") return;

    const text = msg.content.trim();

    lead.projectType ||= extractProjectType(text);
    lead.useCase ||= extractUseCase(text);
    lead.budget ||= extractBudget(text);
    lead.email ||= extractEmail(text);
    lead.phone ||= extractPhone(text);

    // A name is only read from the reply to the name question. Every other
    // turn is a brief or a chip, and "Lead management" — a use-case chip — is
    // two plain words, so it was being filed as the lead's name and reaching
    // the sales team that way.
    if (followsANameQuestion(messages, index)) {
      lead.name ||= extractName(text);
    }
  });

  return lead;
}

export function getNextMissingField(lead: LeadData): keyof LeadData | null {
  const orderedFields: (keyof LeadData)[] = [
    "projectType",
    "useCase",
    "budget",
    "name",
    "email",
  ];

  for (const field of orderedFields) {
    if (!lead[field]) return field;
  }

  return null;
}

export function buildLeadMessage(lead: LeadData) {
  return [
    lead.useCase ? `Use Case: ${lead.useCase}` : "",
    lead.budget ? `Budget: ${lead.budget}` : "",
    lead.phone ? `Phone: ${lead.phone}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}