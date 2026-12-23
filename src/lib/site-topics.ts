import { SITE_TOPICS, SOLUTION_GROUPS, type SiteTopic } from "@/data/site-index";

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\w\s&/+.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Words that carry no topic signal. Without this list "what is website
 * development" scores on "what" and "is" against every topic that happens to
 * contain those letters.
 */
const STOP_WORDS = new Set([
  "what", "whats", "who", "which", "is", "are", "the", "a", "an", "of", "for", "to", "in", "on",
  "about", "tell", "me", "explain", "explained", "your", "you", "yours", "do", "does", "did",
  "can", "could", "would", "please", "i", "we", "us", "my", "our", "it", "its", "this", "that",
  "and", "or", "with", "more", "info", "information", "detail", "details", "know", "want",
  "kya", "kyu", "hai", "hain", "hota", "hoti", "ho", "ke", "ki", "ka", "ko", "se", "me", "mein",
  "mujhe", "aap", "aapka", "aapke", "batao", "bata", "bare", "baare", "samjhao", "matlab",
  "chahiye", "karna", "karte", "kaise", "kitna", "kitne",
]);

function contentTokens(text: string) {
  return normalize(text)
    .split(" ")
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/** "website" and "web", "booking" and "book" — same word for our purposes. */
function tokensMatch(a: string, b: string) {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;

  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return longer.startsWith(shorter) && longer.length - shorter.length <= 4;
}

/**
 * Deliberately strict. The service matcher in chat-intent scores character
 * bigrams, which lets an input with no real signal in it — "kaise ho" — pile
 * up noise across dozens of keywords and cross the threshold. Nothing here
 * scores unless a whole word or a whole alias actually matches.
 */
function scoreTopic(topic: SiteTopic, input: string, inputTokens: string[]) {
  const label = normalize(topic.label);
  let score = 0;

  if (input === label) return 120;

  for (const alias of topic.aliases) {
    const normalizedAlias = normalize(alias);
    if (!normalizedAlias) continue;

    if (input === normalizedAlias) return 110;

    if (normalizedAlias.length >= 4 && input.includes(normalizedAlias)) {
      score = Math.max(score, 45 + Math.min(normalizedAlias.length, 20));
    }
  }

  if (label.length >= 4 && input.includes(label)) {
    score = Math.max(score, 50 + Math.min(label.length, 20));
  }

  const labelTokens = contentTokens(topic.label);
  if (labelTokens.length) {
    const hits = labelTokens.filter((labelToken) =>
      inputTokens.some((inputToken) => tokensMatch(labelToken, inputToken))
    ).length;

    if (hits === labelTokens.length) {
      score = Math.max(score, 40 + hits * 5);
    } else if (hits > 0) {
      score = Math.max(score, Math.round((hits / labelTokens.length) * 30));
    }
  }

  return score;
}

export function findSiteTopics(text: string, limit = 3) {
  const input = normalize(text);
  const inputTokens = contentTokens(text);

  if (!input || !inputTokens.length) return [];

  const ranked = SITE_TOPICS.map((topic) => ({
    topic,
    score: scoreTopic(topic, input, inputTokens),
  }))
    .filter((entry) => entry.score >= 35)
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, limit);
}

export function findSiteTopic(text: string) {
  return findSiteTopics(text, 1)[0] ?? null;
}

const EXPLAINER_PHRASES = [
  "what is", "what are", "what's", "whats", "tell me about", "explain", "describe",
  "how does", "how do you", "what do you mean", "meaning of", "difference between",
  "kya hai", "kya hota", "kya hoti", "kya karte", "kya matlab", "matlab kya",
  "bare me batao", "baare me batao", "ke bare", "samjhao", "samjha do", "batao kya",
];

export function isExplainerIntent(text: string) {
  const input = normalize(text);
  return EXPLAINER_PHRASES.some((phrase) => input.includes(phrase));
}

const LISTING_PHRASES = [
  "what do you offer", "what do you do", "what services", "services do you",
  "what can you", "list of services", "all services", "your services",
  "what solutions", "solutions do you", "which industries", "industries do you",
  "kya kya", "kaun kaun", "sab kuch", "services kya",
];

export function isListingIntent(text: string) {
  const input = normalize(text);
  return LISTING_PHRASES.some((phrase) => input.includes(phrase));
}

/**
 * The business pains visitors actually describe, in the words they use, mapped
 * to the pages that answer them. This is the "my follow-ups keep slipping"
 * route into the site: the visitor names a problem, not a service, and would
 * never have typed "CRM Core".
 */
export type BusinessProblem = {
  id: string;
  signals: string[];
  diagnosis: string;
  topicIds: string[];
};

export const BUSINESS_PROBLEMS: BusinessProblem[] = [
  {
    id: "leads-slipping",
    signals: [
      "losing leads", "lose leads", "leads are lost", "lost leads", "leads slip", "miss follow",
      "missing follow", "follow up", "followup", "follow-up", "leads go cold", "no response to leads",
      "lead leak", "leads kharab", "lead miss", "follow up nahi", "followup nahi", "lead chale jate",
    ],
    diagnosis:
      "Leads are arriving but nobody owns the next step, so they go cold between the enquiry and the call.",
    topicIds: ["crm-core", "workflow-engine", "custom-crm-systems"],
  },
  {
    id: "manual-work",
    signals: [
      "manual work", "doing everything manually", "repetitive", "same work daily", "waste time",
      "time waste", "too much time", "manual process", "copy paste", "manually update",
      "manual kaam", "haath se", "bar bar", "roz roz", "time lagta hai",
    ],
    diagnosis:
      "The team is spending its day on work that a rule could do — updates, reminders, chasing and re-entry.",
    topicIds: ["workflow-automation", "workflow-engine", "automation-audit"],
  },
  {
    id: "excel-chaos",
    signals: [
      "excel", "spreadsheet", "google sheet", "sheets", "whatsapp groups", "scattered",
      "data everywhere", "no single place", "different tools", "register", "diary",
      "excel me", "sheet me", "alag alag",
    ],
    diagnosis:
      "The business runs across sheets, chats and memory, so nobody can see its real position without asking three people.",
    topicIds: ["business-os", "crm-core", "custom-crm-systems"],
  },
  {
    id: "no-visibility",
    signals: [
      "no visibility", "cannot track", "can't track", "dont know what team", "team performance",
      "who did what", "accountability", "no reports", "manual report", "monthly report",
      "pata nahi chalta", "team kya kar rahi", "report banani",
    ],
    diagnosis:
      "There is no live view of what the team did, so reporting is a manual export that is stale by the time it is ready.",
    topicIds: ["dashboards-reports", "admin-control-room", "ai-reports-insights"],
  },
  {
    id: "weak-website",
    signals: [
      "no website", "old website", "outdated website", "website is bad", "need a website",
      "website redesign", "purani website", "website nahi hai", "website banwani",
      "website looks", "website slow",
    ],
    diagnosis:
      "The website is not doing its job as a business system — it does not explain the offer, build trust, or capture enquiries.",
    topicIds: ["web-development", "business-website", "digital-presence-strategy"],
  },
  {
    id: "no-enquiries",
    signals: [
      "no enquiries", "no inquiries", "not getting leads", "no leads from website", "low conversion",
      "visitors but no", "traffic but no", "nobody contacts", "enquiry nahi", "lead nahi aa",
    ],
    diagnosis:
      "People are reaching the site but not converting — the message, the proof and the call-to-action are not placed around what they came for.",
    topicIds: ["landing-pages-campaigns", "business-website", "campaign-optimization"],
  },
  {
    id: "not-ranking",
    signals: [
      "not ranking", "google ranking", "seo", "not showing on google", "search results",
      "no traffic", "organic", "google pe nahi", "ranking nahi",
    ],
    diagnosis:
      "The site has no SEO foundation — structure, metadata, content depth and internal links are not working for search.",
    topicIds: ["seo-analytics", "seo-growth", "analytics-setup"],
  },
  {
    id: "whatsapp-manual",
    signals: [
      "whatsapp manually", "sending whatsapp", "whatsapp follow", "bulk message", "email manually",
      "reminder manually", "whatsapp se", "message bhejte",
    ],
    diagnosis:
      "Messaging is manual, so follow-up depends on who remembers and stops the moment the team gets busy.",
    topicIds: ["whatsapp-email-automation", "workflow-automation"],
  },
  {
    id: "support-load",
    signals: [
      "support queries", "same questions", "customer support", "answering queries", "support team busy",
      "repeat questions", "customer queries", "sawal puchte",
    ],
    diagnosis:
      "The support team keeps answering the same questions by hand instead of handling the ones that actually need a person.",
    topicIds: ["ai-support-agent", "ai-agents", "ai-automation"],
  },
  {
    id: "need-app",
    signals: [
      "need an app", "mobile app", "android app", "ios app", "app for customers", "app banwana",
      "app chahiye", "play store",
    ],
    diagnosis:
      "You need the business in your customers' pocket — bookings, orders, updates and notifications on a phone.",
    topicIds: ["mobile-app-development", "customer-mobile-app", "app-strategy"],
  },
  {
    id: "bookings-manual",
    signals: [
      "bookings manually", "appointment", "scheduling", "slot booking", "take payment",
      "payment collection", "booking system", "appointment nahi", "booking manually",
    ],
    diagnosis:
      "Bookings and payments run on calls and messages, so slots clash, reminders are missed and money is chased afterwards.",
    topicIds: ["booking-payment-system", "booking-order-app", "workflow-automation"],
  },
  {
    id: "tools-disconnected",
    signals: [
      "tools dont talk", "tools do not talk", "not connected", "integrate", "integration",
      "sync data", "data transfer", "double entry", "two systems", "connect our",
    ],
    diagnosis:
      "The tools you already pay for do not talk to each other, so the same data gets entered twice and drifts apart.",
    topicIds: ["integration-services", "api-development"],
  },
  {
    id: "slow-unstable",
    signals: [
      "site is slow", "website slow", "server down", "downtime", "crashes", "not loading",
      "hosting problem", "scale", "traffic load", "slow hai", "band ho jata",
    ],
    diagnosis:
      "The hosting and deployment setup is not built for the load, so performance and uptime are a gamble.",
    topicIds: ["cloud-infrastructure", "devops-deployment", "cloud-architecture"],
  },
  {
    id: "security-worry",
    signals: [
      "data security", "secure", "hacked", "data leak", "compliance", "privacy", "backup",
      "safety", "surakshit",
    ],
    diagnosis:
      "Customer data is sitting in systems nobody has audited, with no clear answer on access, backups or recovery.",
    topicIds: ["security-compliance", "backup-recovery"],
  },
  {
    id: "looks-dated",
    signals: [
      "looks outdated", "looks old", "design is bad", "not premium", "brand looks", "logo",
      "rebrand", "design purana", "acha nahi lagta",
    ],
    diagnosis:
      "The brand and interface are working against you — the product is better than it looks, and buyers judge on what they see.",
    topicIds: ["ui-ux-design", "brand-identity", "brand-positioning"],
  },
  {
    id: "sell-software",
    signals: [
      "saas", "sell software", "subscription product", "software product", "my own product",
      "multi tenant", "product banana",
    ],
    diagnosis:
      "You want a product with subscriptions, tenants, billing and an admin layer — not a one-off build.",
    topicIds: ["saas-development", "saas-platform", "admin-dashboard"],
  },
  {
    id: "paperwork",
    signals: [
      "documents manually", "paperwork", "invoice", "quotation", "proposal", "contract",
      "pdf generate", "report banana", "document banana",
    ],
    diagnosis:
      "Documents are assembled by hand every time — quotations, invoices and reports that a template and a trigger could produce.",
    topicIds: ["document-automation", "workflow-automation"],
  },
  {
    id: "lead-quality",
    signals: [
      "lead quality", "junk leads", "fake leads", "which leads", "prioritise", "prioritize",
      "waste leads", "bekar leads",
    ],
    diagnosis:
      "Every lead looks the same in the list, so the team works them in the order they arrived rather than by who is likely to buy.",
    topicIds: ["lead-scoring", "ai-intelligence"],
  },
  {
    id: "client-portal",
    signals: [
      "client portal", "customer login", "client login", "customer dashboard", "portal",
      "clients can see", "customer access",
    ],
    diagnosis:
      "Clients have no window into their own work, so your team becomes the status-update channel.",
    topicIds: ["client-portal", "admin-dashboard"],
  },
  {
    id: "where-to-start",
    signals: [
      "where do i start", "where to start", "dont know what", "not sure what", "suggest",
      "recommend", "what should i", "kahan se shuru", "kya karna chahiye", "suggestion",
    ],
    diagnosis:
      "The fastest way to find out is to look at where the time and the leads are actually going before building anything.",
    topicIds: ["automation-audit", "digital-presence-strategy", "roi-calculator"],
  },
];

export function findBusinessProblem(text: string) {
  const input = normalize(text);
  if (input.length < 4) return null;

  let best: { problem: BusinessProblem; weight: number } | null = null;

  for (const problem of BUSINESS_PROBLEMS) {
    for (const signal of problem.signals) {
      const normalizedSignal = normalize(signal);

      if (normalizedSignal.length >= 4 && input.includes(normalizedSignal)) {
        const weight = normalizedSignal.length;
        if (!best || weight > best.weight) {
          best = { problem, weight };
        }
      }
    }
  }

  return best?.problem ?? null;
}

export function getTopicsById(ids: string[]) {
  return ids
    .map((id) => SITE_TOPICS.find((topic) => topic.id === id))
    .filter((topic): topic is SiteTopic => Boolean(topic));
}

/** The "what is X" answer, built from whatever that page actually states. */
export function buildTopicAnswer(topic: SiteTopic) {
  const lines = [`${topic.label} — ${topic.summary}`];

  if (topic.problem) lines.push(`\nWhere it helps\n${topic.problem}`);
  if (topic.solution) lines.push(`\nHow we build it\n${topic.solution}`);
  if (topic.impact) lines.push(`\nWhat you get\n${topic.impact}`);
  if (topic.detail) lines.push(`\n${topic.detail}`);

  lines.push(`\nFull detail: ${topic.href}`);

  return lines.join("\n");
}

export function buildProblemAnswer(problem: BusinessProblem) {
  const topics = getTopicsById(problem.topicIds);

  const lines = [problem.diagnosis, "\nWhat usually fixes it:"];

  for (const topic of topics) {
    const firstSentence = topic.summary.split(". ")[0].replace(/[.\s]+$/, "");
    lines.push(`• ${topic.label} → ${firstSentence}. (${topic.href})`);
  }

  lines.push("\nTell me a bit about your setup and I'll point you at the right starting place.");

  return lines.join("\n");
}

export function buildListingAnswer() {
  const lines = [
    "Here's how HNX is organised:",
    "",
    "Services — what we build",
    "• Development → websites, SaaS platforms, mobile apps, custom CRM",
    "• Automation → AI automation, workflow automation, APIs, integrations",
    "• Cloud & DevOps → infrastructure, deployment, maintenance, security",
    "• Design & Growth → UI/UX, landing pages, SEO & analytics, branding",
    "",
    `Solutions — the specific outcomes, grouped as ${SOLUTION_GROUPS.join(", ")}.`,
    "",
    "Industries — healthcare, real estate, education, finance, insurance, retail, ecommerce, manufacturing, automobile, travel and service businesses.",
    "",
    "Ask me about any one of them — \"what is a client portal\", \"what does Business OS do\" — or just tell me the problem you're trying to fix.",
  ];

  return lines.join("\n");
}
