import { NextRequest, NextResponse } from "next/server";
import {
  extractLeadDataFromMessages,
  getNextMissingField,
  buildLeadMessage,
  looksLikePersonName,
  type ChatMessage,
} from "@/lib/lead-parser";
import { CHAT_KNOWLEDGE } from "@/data/chat-knowledge";

type LeadData = ReturnType<typeof extractLeadDataFromMessages>;
type ServiceName = keyof typeof CHAT_KNOWLEDGE.services;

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

    return NextResponse.json(data, { status: azureResponse.status });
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

function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\w\s&/+.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string) {
  return normalizeText(text).split(" ").filter(Boolean);
}

function getLastAssistantMessage(messages: ChatMessage[]) {
  return (
    [...messages].reverse().find((m) => m.role === "assistant")?.content || ""
  );
}

function getLastUserMessage(messages: ChatMessage[]) {
  return [...messages].reverse().find((m) => m.role === "user")?.content || "";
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

function matchIntent(text: string, keywords: readonly string[]) {
  const input = normalizeText(text);
  return keywords.some((keyword) => input.includes(normalizeText(keyword)));
}

function scoreKeywordAgainstInput(
  input: string,
  inputTokens: string[],
  keyword: string
) {
  const normalizedKeyword = normalizeText(keyword);
  const keywordTokens = tokenize(normalizedKeyword);

  let score = 0;

  if (!normalizedKeyword) return 0;

  if (input === normalizedKeyword) {
    score += 100;
  }

  if (input.includes(normalizedKeyword)) {
    score += normalizedKeyword.length > 8 ? 35 : 25;
  }

  if (
    keywordTokens.length > 1 &&
    keywordTokens.every((token) => inputTokens.includes(token))
  ) {
    score += 28;
  }

  for (const kToken of keywordTokens) {
    if (inputTokens.includes(kToken)) {
      score += 12;
      continue;
    }

    for (const iToken of inputTokens) {
      if (iToken === kToken) {
        score += 12;
        continue;
      }

      if (
        kToken.length >= 5 &&
        iToken.length >= 5 &&
        getPrefix(kToken, 3) === getPrefix(iToken, 3)
      ) {
        score += 3;
      }

      if (
        kToken.length >= 6 &&
        iToken.length >= 6 &&
        kToken[0] === iToken[0] &&
        kToken.slice(1, 3) === iToken.slice(1, 3)
      ) {
        score += 1;
      }

      const bi = overlapScore(getBigrams(kToken), getBigrams(iToken));
      const tri = overlapScore(getTrigrams(kToken), getTrigrams(iToken));

      if (tri >= 2) score += 2;
      else if (bi >= 2) score += 1;
    }
  }

  return score;
}

function detectServiceFromKnowledge(inputText: string) {
  const input = normalizeText(inputText);
  const inputTokens = tokenize(input);

  const results = (
    Object.entries(CHAT_KNOWLEDGE.services) as [
      ServiceName,
      (typeof CHAT_KNOWLEDGE.services)[ServiceName]
    ][]
  ).map(([service, config]) => {
    let score = 0;
    const matchedKeywords: string[] = [];

    for (const keyword of config.keywords) {
      const keywordScore = scoreKeywordAgainstInput(input, inputTokens, keyword);

      if (keywordScore > 0) {
        score += keywordScore;
        matchedKeywords.push(keyword);
      }
    }

    score += scoreKeywordAgainstInput(input, inputTokens, service);

    return {
      service,
      score,
      matchedKeywords,
    };
  });

  results.sort((a, b) => b.score - a.score);

  const best = results[0];
  const second = results[1];

  if (!best || best.score < 12) {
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

function getServiceConfig(service?: string | null) {
  if (!service) return null;
  return CHAT_KNOWLEDGE.services[service as ServiceName] || null;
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const azureResponse = await proxyChatToAzure(body);

    if (azureResponse) {
      return azureResponse;
    }

    // The widget posts a single turn ({ question, message }); other callers
    // post a transcript. Normalise, so the local bot below always has
    // something to read even when the hosted bot was skipped.
    const singleTurn =
      typeof body.question === "string" && body.question.trim()
        ? body.question
        : typeof body.message === "string"
          ? body.message
          : "";

    const messages: ChatMessage[] = Array.isArray(body.messages)
      ? body.messages
      : singleTurn
        ? [{ role: "user", content: singleTurn }]
        : [];

    const lastUserMessage = getLastUserMessage(messages);
    const lastAssistantMessage = getLastAssistantMessage(messages);
    const lowerAssistantMessage = normalizeText(lastAssistantMessage);

    let lead = extractLeadDataFromMessages(messages);
    lead = enrichLeadFromMessages(lead, messages);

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

    // 1. Abuse
    if (matchIntent(lastUserMessage, CHAT_KNOWLEDGE.abuse.keywords)) {
      return NextResponse.json({
        mode: "text",
        message: CHAT_KNOWLEDGE.abuse.response,
        quickReplies: CHAT_KNOWLEDGE.abuse.quickReplies,
      });
    }

    // 1b. Contact details. Checked before the staged lead questions so that
    // "talk to team" is answered rather than treated as a project detail —
    // someone asking for a phone number is the furthest along, not the least.
    if (matchIntent(lastUserMessage, CHAT_KNOWLEDGE.contact.keywords)) {
      return NextResponse.json({
        mode: "text",
        message: CHAT_KNOWLEDGE.contact.response,
        quickReplies: CHAT_KNOWLEDGE.contact.quickReplies,
        collected: lead,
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

      return NextResponse.json({
        mode: "action",
        action: "save_lead",
        message:
          "Thanks — I have the details needed. Please confirm and our team will contact you shortly.",
        data: {
          name: updatedLead.name || "",
          email: updatedLead.email || "",
          phone: updatedLead.phone || "",
          projectType: updatedLead.projectType || "General Inquiry",
          budget: updatedLead.budget || "",
          message: buildLeadMessage(updatedLead),
          chatTranscript: messages,
        },
      });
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

    // 11a. "How much for a website" names a service and asks a price in one
    // breath, and so does "website kitne me ban jayegi". Step 9 could not
    // answer either — no service was on the lead yet — and the branches below
    // would reply with the use-case question, which reads as dodging the
    // question that was actually asked. Quote the service instead and let the
    // use case come out of the budget reply.
    if (isPricingIntent(lastUserMessage) && detectedService && !isContactDetailStage) {
      const pricedConfig = getServiceConfig(detectedService);

      if (pricedConfig) {
        return NextResponse.json({
          mode: "text",
          message: pricedConfig.pricingMessage,
          quickReplies: [...pricedConfig.pricingQuickReplies],
          collected: {
            ...lead,
            projectType: detectedService,
          },
          nextField: "budget",
        });
      }
    }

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
    const refreshedLead = enrichLeadFromMessages(lead, messages);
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

      return NextResponse.json({
        mode: "action",
        action: "save_lead",
        message:
          "Thanks — I have the details needed. Please confirm and our team will contact you shortly.",
        data: {
          name: refreshedLead.name || "",
          email: refreshedLead.email || "",
          phone: refreshedLead.phone || "",
          projectType: refreshedLead.projectType || "General Inquiry",
          budget: refreshedLead.budget || "",
          message: buildLeadMessage(refreshedLead),
          chatTranscript: messages,
        },
      });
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
