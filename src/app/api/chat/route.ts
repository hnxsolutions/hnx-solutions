import { NextRequest, NextResponse } from "next/server";
import {
  extractLeadDataFromMessages,
  getNextMissingField,
  buildLeadMessage,
  looksLikePersonName,
  type ChatMessage,
} from "@/lib/lead-parser";
import { CHAT_KNOWLEDGE } from "@/data/chat-knowledge";
import { saveLead } from "@/lib/leads/save";
import { recordChatTurn, type TurnRecord } from "@/lib/chat/analytics";
import {
  detectServiceFromKnowledge,
  getServiceConfig,
  matchIntent,
  matchSmallTalk,
  normalizeText,
} from "@/lib/chat-intent";
import {
  buildListingAnswer,
  buildProblemAnswer,
  buildTopicAnswer,
  findBusinessProblem,
  findSiteTopic,
  findSiteTopics,
  isExplainerIntent,
  isListingIntent,
} from "@/lib/site-topics";

type LeadData = ReturnType<typeof extractLeadDataFromMessages>;

/** How long to wait for the hosted bot before answering locally instead. */
const AZURE_TIMEOUT_MS = 55_000;

/**
 * Ask the hosted bot, or give up quietly so the local one can answer.
 *
 * Returning `null` on failure is the whole point. This used to return a canned
 * "chatbot service is unavailable" message, which meant that whenever the Azure
 * app was stopped — as it was, answering 403 for who knows how long — visitors
 * got that apology even though this file already contains a 772-line knowledge
 * base perfectly capable of answering them. Falling through costs nothing and
 * keeps the chat alive.
 */
/**
 * The site pages the hosted bot drew an answer from, as paths.
 *
 * The bot has always sent these back and the widget has always thrown them
 * away. They are worth showing: a visitor who can see where an answer came
 * from trusts it more, and the link takes them to the page that sells the
 * thing they just asked about.
 *
 * Only this site's own pages, and only as paths, because the chat bubble
 * turns a bare path into a real link; a full URL would render as half link
 * and half text. Two at most -- a wall of citations under every answer reads
 * like a search result, not a conversation.
 *
 * And only where this site's own index agrees the page is the subject. The
 * bot's retrieval is not always sensible: asked whether its past work can be
 * seen, it answered well and cited UI/UX Design and API Development. Sending
 * a visitor there is worse than offering nothing, and judging the citation by
 * whether its title happens to appear in the answer just swaps one guess for
 * another -- "design" shows up in plenty of answers that are not about
 * design. Requiring the local matcher to have reached the same page from the
 * question is a second opinion formed independently, which is the only kind
 * worth having.
 */
function sourcePaths(sources: unknown, question: string): string[] {
  if (!Array.isArray(sources)) return [];

  const agreed = new Set(findSiteTopics(question, 4).map((match) => match.topic.href));
  if (agreed.size === 0) return [];

  const paths = sources
    .map((source) => {
      const url = (source as { url?: unknown })?.url;
      if (typeof url !== "string") return "";

      try {
        const parsed = new URL(url);
        if (!parsed.hostname.endsWith("hnxsolutions.com")) return "";
        return parsed.pathname.replace(/\/+$/, "");
      } catch {
        return "";
      }
    })
    .filter((path) => path.length > 1 && agreed.has(path));

  return [...new Set(paths)].slice(0, 2);
}

async function proxyChatToAzure(body: Record<string, unknown>) {
  const azureUrl = process.env.AZURE_CHATBOT_API_URL;

  if (!azureUrl) {
    return null;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (process.env.AZURE_CHATBOT_API_KEY) {
    headers.Authorization = `Bearer ${process.env.AZURE_CHATBOT_API_KEY}`;
  }

  // The hosted bot's schema requires `question`. The widget may send a plain
  // message or a transcript, so derive it rather than relying on the caller.
  const question =
    typeof body.question === "string" && body.question.trim()
      ? body.question
      : typeof body.message === "string"
        ? body.message
        : getLastUserMessage(Array.isArray(body.messages) ? body.messages : []);

  if (!question?.trim()) {
    return null;
  }

  try {
    const azureResponse = await fetch(azureUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...body, question }),
      cache: "no-store",
      signal: AbortSignal.timeout(AZURE_TIMEOUT_MS),
    });

    if (!azureResponse.ok) {
      throw new Error(`Azure chatbot request failed: ${azureResponse.status}`);
    }

    const data = await azureResponse.json();
    const payload = (data as {
      data?: {
        confidence?: string;
        answer?: string;
        needsHumanSupport?: boolean;
        sources?: unknown;
      };
    })?.data;
    const answer = payload?.answer?.trim() ?? "";

    // A low-confidence answer is the bot saying it does not know, and it says
    // so at length: "I don't have verified information on how to talk to the
    // HNX team" is what a visitor got when asking for a phone number. Passing
    // that on wastes the local knowledge base, which does know. The same goes
    // for needsHumanSupport, which is the bot asking to be handed over.
    if (
      !answer ||
      payload?.confidence === "low" ||
      payload?.needsHumanSupport === true
    ) {
      return null;
    }

    // The bot indexed this site before its prices moved to rupees, so it still
    // quotes "$25,000" for a ₹25,000 package. Until it is re-crawled, answer
    // from the local knowledge base rather than quote the wrong currency.
    // Remove this once the index is refreshed.
    if (/\$\s?\d/.test(answer)) {
      console.warn(
        "Azure chatbot answered with a dollar amount — its index predates the rupee switch; answering from local knowledge instead.",
      );
      return null;
    }

    // Answer in the same shape as every other path here, rather than passing
    // the bot's own envelope through. That is what lets the citations and the
    // follow-up options below exist at all: the widget reads one shape, and
    // until now a bot answer arrived with neither.
    const paths = sourcePaths(payload?.sources, question);

    return NextResponse.json({
      mode: "text",
      message: paths.length ? `${answer}\n\nRead more: ${paths.join("  ·  ")}` : answer,
      // The bot sends no options, so its answers used to end the conversation:
      // a wall of text and nothing to tap. These are the same three the site's
      // own answers offer.
      quickReplies: ["How much does this cost?", "Talk to the team", "What do you offer?"],
    });
  } catch (error) {
    console.error("Azure chatbot proxy error — answering from local knowledge:", error);
    return null;
  }
}

const LOW_SIGNAL_WORDS = new Set([
  "automation",
  "platform",
  "dashboard",
  "design",
  "growth",
  "system",
  "service",
  "services",
  "app",
  "web",
  "software",
  "cloud",
  "ai",
]);

const NEUTRAL_WORDS = new Set([
  "awesome",
  "nice",
  "great",
  "good",
  "okay",
  "ok",
  "cool",
  "fine",
  "yes",
  "no",
  "sure",
  "alright",
  "perfect",
  "done",
  "thanks",
  "thank you",
  "got it",
  "understood",
]);

/**
 * Every budget bracket any service can offer, because detectBudgetOption
 * matches the visitor's reply against this list exactly. The brackets straddle
 * each service's package tiers in src/data/services.ts, so a bracket that is
 * added to a pricingQuickReplies list has to be added here too or the reply
 * stops registering as a budget.
 */
const GLOBAL_BUDGET_OPTIONS = [
  // Web Development
  "Under ₹25k",
  "₹25k–₹55k",
  "₹55k–₹1L",
  "Above ₹1L",
  // SaaS Development
  "Under ₹75k",
  "₹75k–₹1.5L",
  "₹1.5L–₹3L",
  "Above ₹3L",
  // Mobile App Development
  "Under ₹90k",
  "₹90k–₹1.6L",
  "₹1.6L–₹3L",
  // Custom CRM Systems
  "Under ₹1.2L",
  "₹1.2L–₹2.25L",
  "₹2.25L–₹5L",
  "Above ₹5L",
  // DevOps
  "Under ₹35k",
  "₹35k–₹80k",
  "₹80k–₹1.5L",
  "Above ₹1.5L",
  // AI & Automation
  "Under ₹60k",
  "₹60k–₹1.2L",
  "₹1.2L–₹2.5L",
  "Above ₹2.5L",
  // Cloud Solutions
  "Under ₹50k",
  "₹50k–₹1.1L",
  "₹1.1L–₹2L",
  "Above ₹2L",
  // UI/UX Design
  "₹25k–₹65k",
  "₹65k–₹1.5L",
  // Digital Growth
  "Under ₹18k",
  "₹18k–₹35k/month",
  "Above ₹35k/month",
  "Need expert help",
];



function getLastAssistantMessage(messages: ChatMessage[]) {
  return (
    [...messages].reverse().find((m) => m.role === "assistant")?.content || ""
  );
}

function getLastUserMessage(messages: ChatMessage[]) {
  return [...messages].reverse().find((m) => m.role === "user")?.content || "";
}








function getServiceQuickReplies() {
  return [
    "Web Development",
    "SaaS Development",
    "Mobile App Development",
    "Custom CRM Systems",
    "DevOps",
    "AI & Automation",
    "Cloud Solutions",
    "UI/UX Design",
    "Digital Growth",
    "Need suggestion",
  ];
}


function isSuggestionIntent(text: string) {
  const input = normalizeText(text);

  return (
    input === "need" ||
    input === "need suggestion" ||
    input.includes("need suggestion") ||
    input.includes("suggestion") ||
    input.includes("suggest") ||
    input.includes("recommend") ||
    input.includes("recommendation") ||
    input.includes("help me decide") ||
    input.includes("guide me")
  );
}

/**
 * Visitors here write Hinglish as often as English — "website kitne me ban
 * jayegi" is the same question as "how much for a website" and used to fall
 * through to the generic prompt. Bare "kitna" is deliberately absent: "kitna
 * time lagega" is a timeline question, and pricing is tested first.
 */
const PRICING_PHRASES = [
  "price",
  "pricing",
  "cost",
  "budget",
  "how much",
  "quotation",
  "quote",
  "charge",
  "fees",
  "kitne me",
  "kitne ka",
  "kitne ki",
  "kitni ki",
  "kharcha",
  "kharch",
  "daam",
  "paisa",
  "paise",
  "rupay",
];

const TIMELINE_PHRASES = [
  "timeline",
  "time",
  "how long",
  "delivery",
  "duration",
  "deadline",
  "kitna time",
  "kitne din",
  "kitna samay",
  "kab tak",
  "kab milega",
];

function isPricingIntent(text: string) {
  const input = normalizeText(text);

  return PRICING_PHRASES.some((phrase) => input.includes(phrase));
}

function isTimelineIntent(text: string) {
  const input = normalizeText(text);

  return TIMELINE_PHRASES.some((phrase) => input.includes(phrase));
}

function isEmail(text: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
}

function detectUseCaseFromCurrentService(
  lastUserMessage: string,
  currentService?: string | null
) {
  const serviceConfig = getServiceConfig(currentService);
  if (!serviceConfig) return null;

  const input = normalizeText(lastUserMessage);

  for (const option of serviceConfig.useCaseOptions) {
    if (normalizeText(option) === input) {
      return option;
    }
  }

  return null;
}

function detectBudgetOption(lastUserMessage: string) {
  const input = normalizeText(lastUserMessage);

  for (const option of GLOBAL_BUDGET_OPTIONS) {
    if (normalizeText(option) === input) {
      return option;
    }
  }

  return null;
}

function enrichLeadFromMessages(lead: LeadData, messages: ChatMessage[]) {
  const enriched: LeadData = { ...lead };
  const userMessages = messages.filter((m) => m.role === "user").map((m) => m.content);

  if (!enriched.projectType) {
    for (let i = userMessages.length - 1; i >= 0; i--) {
      const detection = detectServiceFromKnowledge(userMessages[i]);
      if (detection.service) {
        enriched.projectType = detection.service;
        break;
      }
    }
  }

  if (enriched.projectType && !enriched.useCase) {
    const serviceConfig = getServiceConfig(enriched.projectType);
    if (serviceConfig) {
      for (let i = userMessages.length - 1; i >= 0; i--) {
        const input = normalizeText(userMessages[i]);
        const matched = serviceConfig.useCaseOptions.find(
          (option) => normalizeText(option) === input
        );
        if (matched && matched !== "Need suggestion") {
          enriched.useCase = matched;
          break;
        }
      }
    }
  }

  if (!enriched.budget) {
    for (let i = userMessages.length - 1; i >= 0; i--) {
      const matchedBudget = detectBudgetOption(userMessages[i]);
      if (matchedBudget) {
        enriched.budget = matchedBudget;
        break;
      }
    }
  }

  if (!enriched.email) {
    for (let i = userMessages.length - 1; i >= 0; i--) {
      if (isEmail(userMessages[i])) {
        enriched.email = userMessages[i].trim();
        break;
      }
    }
  }

  // Only the reply that answers a request for a name counts. Scanning every
  // user message instead meant a use-case chip like "Lead management" was
  // filed as the lead's name, because it is two plain words and arrives
  // earlier in the thread.
  if (!enriched.name) {
    for (let i = messages.length - 1; i >= 1; i--) {
      if (messages[i].role !== "user") continue;

      const asked = normalizeText(messages[i - 1].content);
      const wasAskedForName =
        messages[i - 1].role === "assistant" &&
        (asked.includes("share your name") || asked.includes("your name"));

      if (wasAskedForName && looksLikePersonName(messages[i].content)) {
        enriched.name = messages[i].content.trim();
        break;
      }
    }
  }

  return enriched;
}

function getQuestionForField(field: string, lead: LeadData) {
  switch (field) {
    case "projectType":
      return {
        message: "Sure — which service do you need help with?",
        quickReplies: getServiceQuickReplies(),
      };

    case "useCase": {
      const serviceConfig = getServiceConfig(lead.projectType);
      if (serviceConfig) {
        return {
          message: serviceConfig.useCaseQuestion,
          quickReplies: [...serviceConfig.useCaseOptions],
        };
      }

      return {
        message:
          "Tell me what you want to build or improve, and I’ll guide you to the right service.",
        quickReplies: getServiceQuickReplies(),
      };
    }

    case "budget": {
      const serviceConfig = getServiceConfig(lead.projectType);
      if (serviceConfig) {
        return {
          message: `Understood. What’s your approximate budget for this ${lead.projectType?.toLowerCase() || "project"}?`,
          quickReplies: [...serviceConfig.pricingQuickReplies, "Need suggestion"].filter(
            (v, i, arr) => arr.indexOf(v) === i
          ),
        };
      }

      return {
        message: `Understood. What’s your approximate budget for this ${lead.projectType?.toLowerCase() || "project"}?`,
        quickReplies: [
          "Under 25k",
          "25k–50k",
          "50k–1L",
          "Above 1L",
          "Need suggestion",
        ],
      };
    }

    case "name":
      return {
        message: "Great. Please share your name so our team can contact you.",
        quickReplies: [],
      };

    case "email":
      return {
        message: "Please share your email address.",
        quickReplies: [],
      };

    default:
      return {
        message: "Please share a few details about your requirement.",
        quickReplies: [],
      };
  }
}

/**
 * Words that turn a service someone merely mentioned into one they say they
 * want. "CRM chahiye" and "we need a mobile app" are briefs; "how does your
 * CRM compare" is not, and should still be answered rather than met with the
 * use-case question.
 */
const BUILD_INTENT_PHRASES = [
  "i need", "we need", "i want", "we want", "looking for", "look for",
  "build", "develop", "make me", "create", "get a", "set up", "setup",
  "interested in", "planning", "plan to", "require", "help me with",
  "chahiye", "chahiye tha", "banwana", "banwani", "banana hai", "bana do",
  "karwana", "karwani", "lena hai", "shuru karna", "start karna",
];

/** A tap on one of the service chips the assistant offers. */
function isServiceQuickReply(lastUserMessage: string) {
  const normalized = normalizeText(lastUserMessage);

  return getServiceQuickReplies().some(
    (reply) => normalizeText(reply) === normalized
  );
}

/**
 * Does the visitor say they want something built?
 *
 * Such a message goes to the guided flow rather than to the hosted bot: the
 * bot answers it with a summary of what HNX offers, which reads fine and
 * collects nothing, so a visitor who arrived ready to buy leaves without the
 * team ever hearing about it.
 */
function hasBuildIntent(lastUserMessage: string) {
  if (isExplainerIntent(lastUserMessage)) return false;

  const detection = detectServiceFromKnowledge(lastUserMessage);
  if (!detection.service || detection.confidence === "low") return false;

  const normalized = normalizeText(lastUserMessage);

  return BUILD_INTENT_PHRASES.some((phrase) => normalized.includes(phrase));
}

/**
 * Is this message the answer to the question the assistant just asked, rather
 * than something new?
 *
 * It decides who gets to reply. A tap on a quick reply has to reach the staged
 * flow: several chips double as topic names — "Lead management" is both a CRM
 * use-case option and an alias of the CRM Core page — so otherwise the visitor
 * picks their use case and gets an encyclopedia entry, or the hosted bot's
 * essay on lead management, instead of the next step. The same holds for the
 * name and email replies, which are detail, not a question.
 */
function isReplyToStagedQuestion(
  lastUserMessage: string,
  lowerAssistantMessage: string,
  lead: LeadData
) {
  const normalized = normalizeText(lastUserMessage);
  if (!normalized) return false;

  const stagedConfig = getServiceConfig(lead.projectType);
  const stagedOptions = [
    ...(stagedConfig
      ? [...stagedConfig.useCaseOptions, ...stagedConfig.pricingQuickReplies]
      : []),
    ...GLOBAL_BUDGET_OPTIONS,
  ];

  if (stagedOptions.some((option) => normalizeText(option) === normalized)) {
    return true;
  }

  const awaitingContactDetail =
    lowerAssistantMessage.includes("your name") ||
    lowerAssistantMessage.includes("email address") ||
    lowerAssistantMessage.includes("phone number");

  return Boolean(awaitingContactDetail && (isEmail(lastUserMessage) || looksLikePersonName(lastUserMessage)));
}

/**
 * The answers the site itself is the authority on, given before the hosted bot
 * is asked. Each one is either something the bot has repeatedly got wrong
 * (prices from its pre-rupee crawl, "I don't have verified information on how
 * to talk to the team") or something no crawl could hold — small talk, and the
 * pains visitors describe in their own words.
 *
 * Everything here reads only the visitor's last message, so it does not need
 * the staged lead state the rest of the handler builds up.
 */
function answerFromSiteKnowledge(
  lastUserMessage: string,
  lowerAssistantMessage: string,
  lead: LeadData
) {
  if (!lastUserMessage.trim()) return null;

  if (matchIntent(lastUserMessage, CHAT_KNOWLEDGE.abuse.keywords)) {
    return NextResponse.json({
      mode: "text",
      message: CHAT_KNOWLEDGE.abuse.response,
      quickReplies: CHAT_KNOWLEDGE.abuse.quickReplies,
    });
  }

  if (isReplyToStagedQuestion(lastUserMessage, lowerAssistantMessage, lead)) {
    return null;
  }

  // Skipped while a contact detail is expected, so a reply like "Nice" stays
  // the name the visitor just gave rather than being read as small talk.
  const awaitingContactDetail =
    lowerAssistantMessage.includes("share your name") ||
    lowerAssistantMessage.includes("your name") ||
    lowerAssistantMessage.includes("email address") ||
    lowerAssistantMessage.includes("phone number");

  if (!awaitingContactDetail) {
    const smallTalk = matchSmallTalk(lastUserMessage);

    if (smallTalk) {
      return NextResponse.json({
        mode: "text",
        message: smallTalk.response,
        quickReplies: [...smallTalk.quickReplies],
        collected: lead,
      });
    }
  }

  // Someone asking for a phone number is the furthest along, not the least.
  if (matchIntent(lastUserMessage, CHAT_KNOWLEDGE.contact.keywords)) {
    return NextResponse.json({
      mode: "text",
      message: CHAT_KNOWLEDGE.contact.response,
      quickReplies: CHAT_KNOWLEDGE.contact.quickReplies,
      collected: lead,
    });
  }

  const detectedService = detectServiceFromKnowledge(lastUserMessage).service;

  // "How much for a website" names a service and asks a price in one breath.
  // Service detection used to win, so the reply was the use-case question.
  if (isPricingIntent(lastUserMessage) && detectedService) {
    const pricedConfig = getServiceConfig(detectedService);

    if (pricedConfig) {
      return NextResponse.json({
        mode: "text",
        message: pricedConfig.pricingMessage,
        quickReplies: [...pricedConfig.pricingQuickReplies],
        collected: { ...lead, projectType: detectedService },
        nextField: "budget",
      });
    }
  }

  if (isServiceQuickReply(lastUserMessage)) {
    return null;
  }

  if (isListingIntent(lastUserMessage)) {
    return NextResponse.json({
      mode: "text",
      message: buildListingAnswer(),
      quickReplies: getServiceQuickReplies(),
      collected: lead,
    });
  }

  // "What is a client portal" — an explainer, not a brief. The site has a page
  // for every one of these and its own words are the best answer, so the reply
  // is built from that page rather than a second copy kept here. A bare topic
  // name ("Business OS") counts too: that needs an exact label or alias match,
  // which is what the high score means.
  const topicMatch = findSiteTopic(lastUserMessage);

  if (topicMatch && (isExplainerIntent(lastUserMessage) || topicMatch.score >= 100)) {
    return NextResponse.json({
      mode: "text",
      message: buildTopicAnswer(topicMatch.topic),
      quickReplies:
        topicMatch.topic.kind === "service"
          ? ["How much does this cost?", "Start this project", "Talk to the team"]
          : ["How much does this cost?", "Talk to the team", "What do you offer?"],
      collected: lead,
    });
  }

  // The visitor describes a pain rather than naming a service — "leads keep
  // slipping", "sab excel me hai". They would never type "CRM Core".
  if (!awaitingContactDetail) {
    const businessProblem = findBusinessProblem(lastUserMessage);

    if (businessProblem) {
      return NextResponse.json({
        mode: "text",
        message: buildProblemAnswer(businessProblem),
        quickReplies: ["Tell me more", "How much does this cost?", "Talk to the team"],
        collected: lead,
      });
    }
  }

  // Anything else — including a brief like "CRM chahiye" — falls through to
  // the guided flow, which asks for the use case, the budget and a way to
  // reach them. The business-problem match above runs first on purpose, so
  // "we need to stop losing leads" is still answered as the problem it
  // describes rather than turned straight into a questionnaire.
  return null;
}

/**
 * Write the finished chat lead down, then tell the visitor it is with the team.
 *
 * Until this existed the assistant collected a name, an email and a budget,
 * said the team would be in touch, and threw the lot away: the route answered
 * with { action: "save_lead" } and nothing on either side ever acted on it.
 *
 * The route is stateless and rebuilds the lead from the transcript on every
 * turn, so the completion branch can fire again on later messages. The key
 * below makes that harmless — the same visitor, email and day resolve to the
 * same lead, and a repeat returns the stored one instead of a duplicate. A
 * genuinely new enquiry on another day still gets through.
 */
async function persistChatLead(
  req: NextRequest,
  lead: LeadData,
  messages: ChatMessage[],
  sessionId: string,
  turn: TurnRecord,
) {
  const email = (lead.email || "").trim().toLowerCase();
  const name = (lead.name || "").trim();
  const day = new Date().toISOString().slice(0, 10);
  const who = sessionId || email;

  const result = await saveLead({
    name,
    email,
    phone: lead.phone || "",
    projectType: lead.projectType || "General Inquiry",
    budget: lead.budget || "",
    // The model requires a message; the guided flow never asks for one, so the
    // answers it did collect stand in for it.
    message: buildLeadMessage(lead) || "Enquiry raised through the chat assistant.",
    source: "ai_chat",
    submissionKey: `chat_${who}_${email}_${day}`,
    ipAddress:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "",
    userAgent: req.headers.get("user-agent") || "",
    chatTranscript: messages,
  });

  if (!result.ok) {
    // Storing failed, so this reply is the only place the details still exist.
    // Hand over a way to reach a human rather than claiming it was received.
    return NextResponse.json({
      mode: "text",
      message:
        `Sorry ${name || "there"} — I could not pass your details on just now. Please reach the team directly and they will pick this up:\n\n` +
        "• Phone → +91 98963 24736 or +91 98175 58010\n" +
        "• WhatsApp → wa.me/919896324736\n" +
        "• Email → hnxtechnologies@gmail.com",
      quickReplies: ["Start again"],
      collected: lead,
    });
  }

  turn.leadCaptured = true;

  const firstName = name.split(" ")[0] || "there";

  return NextResponse.json({
    mode: "text",
    message:
      `Thanks ${firstName} — your details are with our team. Someone from HNX will contact you on ${email} shortly.\n\n` +
      "Anything else you would like to know meanwhile?",
    quickReplies: ["What do you build?", "Talk to the team", "Start again"],
    collected: lead,
    leadId: result.lead.id,
  });
}

/**
 * Answer one turn.
 *
 * Split out from POST so that every reply, down whichever of the three paths
 * produced it, passes one place that can record what happened. Tagging each
 * of the twenty-odd returns instead would have meant missing some, which is
 * exactly how the earlier transcript bug survived.
 */
async function respond(req: NextRequest, turn: TurnRecord) {
  try {
    const body = await req.json();

    // The widget posts a single turn ({ question, message }); other callers
    // post a transcript. Normalise, so the local bot below always has
    // something to read even when the hosted bot was skipped.
    const singleTurn =
      typeof body.question === "string" && body.question.trim()
        ? body.question
        : typeof body.message === "string"
          ? body.message
          : "";

    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : "";

    const messages: ChatMessage[] = Array.isArray(body.messages)
      ? body.messages
      : singleTurn
        ? [{ role: "user", content: singleTurn }]
        : [];

    const lastUserMessage = getLastUserMessage(messages);
    turn.sessionId = sessionId;
    turn.question = lastUserMessage;

    const lastAssistantMessage = getLastAssistantMessage(messages);
    const lowerAssistantMessage = normalizeText(lastAssistantMessage);

    /**
     * "Start again" has to actually start again.
     *
     * This route keeps nothing between turns — it rebuilds the lead from the
     * transcript every time. So answering "Start again" with an empty lead
     * changed nothing: the next message re-read the whole history and the old
     * service, budget and name came straight back. Reading only what follows
     * the reset makes the visitor's request mean something. It matters more
     * now that the widget keeps the conversation across a reload.
     */
    const resetAt = messages.reduce(
      (latest, message, index) =>
        message.role === "user" && normalizeText(message.content) === "start again"
          ? index
          : latest,
      -1,
    );
    const liveMessages = resetAt === -1 ? messages : messages.slice(resetAt + 1);

    let lead = extractLeadDataFromMessages(liveMessages);
    lead = enrichLeadFromMessages(lead, liveMessages);

    // The site's own data answers before the hosted bot gets a turn. The bot
    // is a crawl of this site, so on anything the site states outright — what
    // a service is, what a page costs, how to reach the team — it can only be
    // as fresh as its last index, and it currently quotes prices from before
    // the rupee switch. Where we hold the answer, we give that one; the bot
    // still handles everything else.
    turn.topic = lead.projectType || undefined;

    const siteAnswer = answerFromSiteKnowledge(
      lastUserMessage,
      lowerAssistantMessage,
      lead
    );

    if (siteAnswer) {
      turn.answeredBy = "site";
      turn.topic =
        findSiteTopic(lastUserMessage)?.topic.label || lead.projectType || undefined;
      return siteAnswer;
    }

    // The hosted bot is skipped for a staged reply for the same reason the
    // knowledge layer is: it would answer "Lead management" with an essay on
    // lead management, and the lead would never reach the next question.
    const goesToGuidedFlow =
      isReplyToStagedQuestion(lastUserMessage, lowerAssistantMessage, lead) ||
      isServiceQuickReply(lastUserMessage) ||
      hasBuildIntent(lastUserMessage);

    if (!goesToGuidedFlow) {
      const azureResponse = await proxyChatToAzure(body);

      if (azureResponse) {
        turn.answeredBy = "bot";
        return azureResponse;
      }

      // Nobody had an answer: the site did not recognise it, the bot declined,
      // and the visitor had not tapped a chip or replied to a question. This
      // is the real gap worth reading in the numbers later.
      turn.unresolved = true;
    }

    const currentService = lead.projectType || null;
    const currentConfig = getServiceConfig(currentService);

    const detectedUseCase = detectUseCaseFromCurrentService(
      lastUserMessage,
      currentService
    );
    const detectedBudget = detectBudgetOption(lastUserMessage);

    const nextField = getNextMissingField(lead);

    const isProjectTypeStage =
      nextField === "projectType" ||
      lowerAssistantMessage.includes("which service do you need help with") ||
      lowerAssistantMessage.includes("what would you like help with");

    const isUseCaseStage =
      nextField === "useCase" ||
      lowerAssistantMessage.includes(normalizeText(currentConfig?.useCaseQuestion || ""));

    const isBudgetStage =
      nextField === "budget" ||
      lowerAssistantMessage.includes("approximate budget") ||
      lowerAssistantMessage.includes("budget for this");

    // Once the lead is being asked for a name, email or phone, their reply is
    // contact detail, not a brief. The fuzzy service matcher does not know
    // that: it read "Karandeep Singh" as Digital Growth with high confidence
    // and overwrote the service the visitor had actually asked about, so the
    // lead reached the team under the wrong one.
    const isContactDetailStage =
      nextField === "name" ||
      nextField === "email" ||
      nextField === "phone" ||
      lowerAssistantMessage.includes("share your name") ||
      lowerAssistantMessage.includes("email address") ||
      lowerAssistantMessage.includes("phone number");

    turn.isContactDetail = isContactDetailStage;

    // 1. Abuse
    if (matchIntent(lastUserMessage, CHAT_KNOWLEDGE.abuse.keywords)) {
      return NextResponse.json({
        mode: "text",
        message: CHAT_KNOWLEDGE.abuse.response,
        quickReplies: CHAT_KNOWLEDGE.abuse.quickReplies,
      });
    }

    // 2. Start again
    if (normalizeText(lastUserMessage) === "start again") {
      return NextResponse.json({
        mode: "text",
        message: CHAT_KNOWLEDGE.greetings.response,
        quickReplies: CHAT_KNOWLEDGE.greetings.quickReplies,
        collected: {},
        nextField: "projectType",
      });
    }

    // 3. Greetings
    if (
      matchIntent(lastUserMessage, CHAT_KNOWLEDGE.greetings.keywords) &&
      !currentService
    ) {
      return NextResponse.json({
        mode: "text",
        message: CHAT_KNOWLEDGE.greetings.response,
        quickReplies: CHAT_KNOWLEDGE.greetings.quickReplies,
        collected: lead,
      });
    }

    // 4. Closing
    if (matchIntent(lastUserMessage, CHAT_KNOWLEDGE.closing.keywords)) {
      return NextResponse.json({
        mode: "text",
        message: CHAT_KNOWLEDGE.closing.response,
        quickReplies: CHAT_KNOWLEDGE.closing.quickReplies,
      });
    }

    // 5. Neutral acknowledgements
    if (NEUTRAL_WORDS.has(normalizeText(lastUserMessage))) {
      return NextResponse.json({
        mode: "text",
        message:
          currentConfig
            ? "Got it. Please choose one of the options below or tell me a bit more about your requirement."
            : "Got it. Tell me what you want to build or choose one of the services below.",
        quickReplies:
          currentConfig && isUseCaseStage
            ? [...currentConfig.useCaseOptions]
            : currentConfig && isBudgetStage
            ? [...currentConfig.pricingQuickReplies]
            : getServiceQuickReplies(),
        collected: lead,
        nextField: nextField || "projectType",
      });
    }

    // 6. Suggestion intent must be handled BEFORE service detection
    if (isSuggestionIntent(lastUserMessage)) {
      if (isProjectTypeStage || !currentService) {
        return NextResponse.json({
          mode: "text",
          message:
            "Sure — here’s a simple guide:\n\n• Web Development → best for websites, ecommerce, portals, and custom web platforms.\n• SaaS Development → best for subscription-based software products.\n• Mobile App Development → best when users need a phone app or notifications.\n• Custom CRM Systems → best for lead management, pipelines, customer workflows, owned dashboards, and automation.\n• DevOps → best for CI/CD, deployment, infrastructure automation, and reliability.\n• AI & Automation → best for chatbots, intelligent agents, workflow automation, and document processing.\n• Cloud Solutions → best for architecture, migration, scaling, and hosting.\n• UI/UX Design → best for research, interface design, wireframes, prototypes, and design systems.\n• Digital Growth → best for SEO, analytics, performance, and conversion improvement.\n\nWhat sounds closest to your requirement?",
          quickReplies: [
            "Web Development",
            "SaaS Development",
            "Mobile App Development",
            "Custom CRM Systems",
            "DevOps",
            "AI & Automation",
            "Cloud Solutions",
            "UI/UX Design",
            "Digital Growth",
          ],
          collected: lead,
          nextField: "projectType",
        });
      }

      if (isUseCaseStage && currentConfig) {
        return NextResponse.json({
          mode: "text",
          message: currentConfig.suggestionMessage,
          quickReplies: [...currentConfig.useCaseOptions].filter(
            (reply) => reply !== "Need suggestion"
          ),
          collected: lead,
          nextField: "useCase",
        });
      }

      if (isBudgetStage && currentConfig) {
        return NextResponse.json({
          mode: "text",
          message: currentConfig.pricingMessage,
          quickReplies: [...currentConfig.pricingQuickReplies],
          collected: lead,
          nextField: "budget",
        });
      }
    }

    // 7. If current service exists and user picked a valid use-case option, move forward
    if (currentService && detectedUseCase && detectedUseCase !== "Need suggestion") {
      const updatedLead = {
        ...lead,
        useCase: detectedUseCase,
      };

      return NextResponse.json({
        mode: "text",
        message: `Understood. What’s your approximate budget for this ${currentService.toLowerCase()}?`,
        quickReplies: [...(currentConfig?.pricingQuickReplies || GLOBAL_BUDGET_OPTIONS)],
        collected: updatedLead,
        nextField: "budget",
      });
    }

    // 8. Budget option selected
    if (detectedBudget) {
      const updatedLead = {
        ...lead,
        budget: detectedBudget,
      };

      if (!updatedLead.name) {
        return NextResponse.json({
          mode: "text",
          message: "Great. Please share your name so our team can contact you.",
          quickReplies: [],
          collected: updatedLead,
          nextField: "name",
        });
      }

      if (!updatedLead.email) {
        return NextResponse.json({
          mode: "text",
          message: "Please share your email address.",
          quickReplies: [],
          collected: updatedLead,
          nextField: "email",
        });
      }

      return persistChatLead(req, updatedLead, liveMessages, sessionId, turn);
    }

    // 9. Pricing intent
    if (isPricingIntent(lastUserMessage) && currentConfig) {
      return NextResponse.json({
        mode: "text",
        message: currentConfig.pricingMessage,
        quickReplies: [...currentConfig.pricingQuickReplies],
        collected: lead,
        nextField: "budget",
      });
    }

    if (isPricingIntent(lastUserMessage) && !currentService) {
      return NextResponse.json({
        mode: "text",
        message:
          "Pricing depends on the service, features, complexity, and timeline. Tell me what you want to build or improve, and I’ll guide you with the most relevant estimate.",
        quickReplies: getServiceQuickReplies(),
        collected: lead,
      });
    }

    // 10. Timeline
    if (isTimelineIntent(lastUserMessage)) {
      return NextResponse.json({
        mode: "text",
        message:
          "Timeline depends on the service and complexity. A simple website or design package can take days, while SaaS, mobile apps, CRM systems, AI automation, or cloud work can take weeks. Tell me your requirement and I’ll guide you better.",
        quickReplies: currentConfig
          ? [...currentConfig.useCaseOptions]
          : getServiceQuickReplies(),
        collected: lead,
      });
    }

    // 11. Service detection / switching only after suggestion/use-case handling
    const serviceDetection = detectServiceFromKnowledge(lastUserMessage);
    const detectedService = serviceDetection.service;

    const isExplicitSwitchPhrase =
      CHAT_KNOWLEDGE.serviceSwitchPhrases.some((phrase) =>
        normalizeText(lastUserMessage).includes(normalizeText(phrase))
      );

    const normalizedUser = normalizeText(lastUserMessage);
    const isLowSignalSingleWord =
      currentService &&
      !isExplicitSwitchPhrase &&
      LOW_SIGNAL_WORDS.has(normalizedUser);

    const canSwitchService =
      !currentService ||
      isExplicitSwitchPhrase ||
      serviceDetection.confidence === "high";

    if (
      detectedService &&
      detectedService !== currentService &&
      canSwitchService &&
      !isLowSignalSingleWord &&
      !isContactDetailStage
    ) {
      const serviceConfig = getServiceConfig(detectedService);

      if (serviceConfig) {
        return NextResponse.json({
          mode: "text",
          message: `Understood — you'd like help with ${detectedService}. ${serviceConfig.useCaseQuestion}`,
          quickReplies: [...serviceConfig.useCaseOptions],
          collected: {
            ...lead,
            projectType: detectedService,
            useCase: "",
          },
          nextField: "useCase",
          debug:
            process.env.NODE_ENV === "development"
              ? {
                  detectedService,
                  confidence: serviceDetection.confidence,
                  scores: serviceDetection.scores.slice(0, 3),
                }
              : undefined,
        });
      }
    }

    // 12. Fresh service start if no current service
    if (!currentService && detectedService) {
      const serviceConfig = getServiceConfig(detectedService);

      if (serviceConfig) {
        return NextResponse.json({
          mode: "text",
          message: `Understood — you'd like help with ${detectedService}. ${serviceConfig.useCaseQuestion}`,
          quickReplies: [...serviceConfig.useCaseOptions],
          collected: {
            ...lead,
            projectType: detectedService,
          },
          nextField: "useCase",
        });
      }
    }

    // 13. Completion
    const refreshedLead = enrichLeadFromMessages(lead, liveMessages);
    const refreshedNextField = getNextMissingField(refreshedLead);

    if (
      !refreshedNextField &&
      refreshedLead.projectType &&
      refreshedLead.useCase &&
      refreshedLead.budget
    ) {
      if (!refreshedLead.name) {
        return NextResponse.json({
          mode: "text",
          message: "Great. Please share your name so our team can contact you.",
          quickReplies: [],
          collected: refreshedLead,
          nextField: "name",
        });
      }

      if (!refreshedLead.email) {
        return NextResponse.json({
          mode: "text",
          message: "Please share your email address.",
          quickReplies: [],
          collected: refreshedLead,
          nextField: "email",
        });
      }

      return persistChatLead(req, refreshedLead, liveMessages, sessionId, turn);
    }

    // 14. Default staged question
    const nextQuestion = getQuestionForField(
      refreshedNextField || "projectType",
      refreshedLead
    );

    return NextResponse.json({
      mode: "text",
      message: nextQuestion.message,
      quickReplies: nextQuestion.quickReplies,
      collected: refreshedLead,
      nextField: refreshedNextField || "projectType",
      debug:
        process.env.NODE_ENV === "development"
          ? {
              detectedService,
              confidence: serviceDetection.confidence,
              scores: serviceDetection.scores.slice(0, 3),
            }
          : undefined,
    });
  } catch (error) {
    console.error("Chat route error:", error);

    turn.answeredBy = "error";
    turn.unresolved = true;

    return NextResponse.json(
      {
        mode: "text",
        message: CHAT_KNOWLEDGE.fallback.response,
        quickReplies: CHAT_KNOWLEDGE.fallback.quickReplies,
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();

  // respond() fills this in as it goes; the defaults describe a turn that
  // reached the guided flow and was answered there.
  const turn: TurnRecord = {
    sessionId: "",
    question: "",
    answeredBy: "flow",
    unresolved: false,
    leadCaptured: false,
    isContactDetail: false,
  };

  const response = await respond(req, turn);

  // Deliberately not awaited: the answer is already decided, and a slow write
  // must not hold up the visitor's reply or turn it into an error.
  void recordChatTurn({ ...turn, durationMs: Date.now() - startedAt });

  return response;
}
