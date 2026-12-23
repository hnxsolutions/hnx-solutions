import { services } from "@/data/services";
import { aiAutomationSolutions } from "@/data/solutions/aiAutomationSolutions";
import { cloudDevopsSolutions } from "@/data/solutions/cloudDevopsSolutions";
import { designGrowthSolutions } from "@/data/solutions/designGrowthSolutions";
import { mobileAppSolutions } from "@/data/solutions/mobileAppSolutions";
import { webSaasSolutions } from "@/data/solutions/webSaasSolutions";
import type { SolutionPageData } from "@/data/solutions/types";

/**
 * One entry per place on the site a visitor can ask about: every service,
 * every solution page, every industry, and the company pages.
 *
 * It is derived rather than written out, so a solution page and the chatbot
 * cannot drift apart: the explainer the assistant reads out is the same
 * description the page shows, and a new solution is answerable the moment it
 * is added to the data. Only the CRM solutions and the company pages are
 * listed by hand, because those pages carry their copy in the component.
 */
export type SiteTopicKind = "service" | "solution" | "industry" | "page";

export type SiteTopic = {
  id: string;
  label: string;
  href: string;
  kind: SiteTopicKind;
  group: string;
  /** What it is — the answer to "what is X". */
  summary: string;
  /** The business pain it addresses, where the page states one. */
  problem?: string;
  /** How HNX approaches it. */
  solution?: string;
  /** What the client ends up with. */
  impact?: string;
  /** Price and timeline, for the services that publish them. */
  detail?: string;
  /** Extra words a visitor might use for this topic. */
  aliases: string[];
};

function fromSolution(group: string, solution: SolutionPageData): SiteTopic {
  return {
    id: solution.slug,
    label: solution.label,
    href: solution.href,
    kind: "solution",
    group,
    summary: solution.description,
    problem: solution.problem,
    solution: solution.solution,
    impact: solution.impact,
    aliases: [solution.label, solution.eyebrow, solution.slug.replace(/-/g, " ")],
  };
}

/**
 * What visitors call each service, which is rarely its title. The tags on a
 * service ("SEO Ready", "Fast Performance") read like aliases but are not:
 * matching on them sends anyone who types "fast" to web development.
 */
const SERVICE_ALIASES: Record<string, string[]> = {
  "web-development": ["website", "web site", "websites", "web app", "web application", "website banwani hai", "site banani hai"],
  "saas-development": ["saas", "saas product", "subscription software", "software product", "multi tenant"],
  "mobile-app-development": ["mobile app", "android app", "ios app", "flutter", "app banwana hai", "phone app"],
  "custom-crm-systems": ["crm", "custom crm", "sales crm", "lead management system", "customer management"],
  "ai-automation": ["ai", "artificial intelligence", "chatbot", "ai agent", "gpt", "ai bot"],
  "workflow-automation": ["workflow", "process automation", "manual work", "repetitive work", "automate"],
  "api-development": ["api", "rest api", "backend api", "endpoints"],
  "integration-services": ["integration", "integrate", "connect tools", "third party", "sync data"],
  "devops-deployment": ["devops", "deployment", "ci cd", "pipeline", "server setup"],
  "cloud-infrastructure": ["cloud", "aws", "azure", "hosting", "server", "infrastructure"],
  "maintenance-support": ["maintenance", "support", "amc", "bug fixing", "upkeep"],
  "security-compliance": ["security", "compliance", "audit", "data protection", "secure"],
  "ui-ux-design": ["ui", "ux", "design", "wireframe", "prototype", "figma", "user experience"],
  "landing-pages-campaigns": ["landing page", "campaign page", "ad landing", "lead page"],
  "seo-analytics": ["seo", "google ranking", "analytics", "traffic", "search ranking"],
  "brand-identity": ["branding", "brand", "logo", "identity", "brand design"],
};

const serviceTopics: SiteTopic[] = services.map((service) => ({
  id: service.id,
  label: service.title,
  href: `/services/${service.id}`,
  kind: "service",
  group: "Services",
  summary: service.fullDescription,
  problem: service.problems?.[0],
  solution: service.heroDescription,
  impact: service.bestFor,
  detail: `${service.startingPrice} · ${service.timeline}`,
  aliases: [
    service.title,
    service.badge,
    service.id.replace(/-/g, " "),
    ...(SERVICE_ALIASES[service.id] ?? []),
  ],
}));

const solutionTopics: SiteTopic[] = [
  ...webSaasSolutions.map((item) => fromSolution("Web & SaaS", item)),
  ...mobileAppSolutions.map((item) => fromSolution("Mobile Apps", item)),
  ...aiAutomationSolutions.map((item) => fromSolution("AI & Automation", item)),
  ...cloudDevopsSolutions.map((item) => fromSolution("Cloud & DevOps", item)),
  ...designGrowthSolutions.map((item) => fromSolution("Design & Growth", item)),
];

/**
 * The CRM solution pages keep their copy inside the page components, so these
 * summaries are written here and have to be kept in step with those pages.
 */
const crmTopics: SiteTopic[] = [
  {
    id: "business-os",
    label: "Business OS",
    href: "/solutions/crm/business-os",
    kind: "solution",
    group: "CRM",
    summary:
      "One connected system for the whole business — leads, customers, tasks, teams, payments and reporting in a single place instead of scattered sheets and tools.",
    problem:
      "Work lives in WhatsApp, Excel and someone's memory, so nobody can see the real position of the business without asking three people.",
    solution:
      "A CRM built around how your company actually runs: your stages, your roles, your approvals, your numbers.",
    impact: "One source of truth the owner and the team both trust.",
    aliases: ["business os", "business operating system", "all in one crm", "complete crm"],
  },
  {
    id: "crm-core",
    label: "CRM Core",
    href: "/solutions/crm/crmcore",
    kind: "solution",
    group: "CRM",
    summary:
      "The lead and customer engine: capture, assign, follow up, track stages, and keep a full history of every conversation.",
    problem: "Leads arrive from many places, get assigned by hand, and go cold because nobody owns the follow-up.",
    solution:
      "Automatic capture and assignment, stage pipelines, reminders, and a timeline on every lead.",
    impact: "Fewer lost leads and a follow-up process that does not depend on memory.",
    aliases: ["crm core", "lead management", "pipeline", "lead tracking", "follow up system"],
  },
  {
    id: "admin-control-room",
    label: "Admin Control Room",
    href: "/solutions/crm/admin-control-room",
    kind: "solution",
    group: "CRM",
    summary:
      "The owner's view: roles and permissions, team performance, approvals, and control over what each person can see and do.",
    problem: "Everyone can see everything, approvals happen on calls, and there is no record of who changed what.",
    solution: "Role-based access, approval flows, activity logs, and team-level visibility.",
    impact: "Control and accountability without the owner sitting in every decision.",
    aliases: ["admin panel", "control room", "roles", "permissions", "team management", "approvals"],
  },
  {
    id: "workflow-engine",
    label: "Workflow Engine",
    href: "/solutions/crm/workflow-engine",
    kind: "solution",
    group: "CRM",
    summary:
      "Rules that run the repetitive work: auto-assignment, reminders, status changes, escalations and notifications triggered by what happens in the CRM.",
    problem: "The team spends its day on reminders, status updates and chasing — work a rule could do.",
    solution: "Trigger-and-action workflows set up around your process, with escalations when something stalls.",
    impact: "Hours of manual coordination removed every week.",
    aliases: ["workflow", "automation rules", "triggers", "auto assignment", "escalation"],
  },
  {
    id: "ai-intelligence",
    label: "AI Intelligence",
    href: "/solutions/crm/ai-intelligence",
    kind: "solution",
    group: "CRM",
    summary:
      "AI inside the CRM: lead scoring, suggested next actions, summaries of long conversations, and answers drawn from your own data.",
    problem: "The data is there but nobody has time to read it, so good leads look the same as weak ones.",
    solution: "Scoring, summarisation and recommendations that run on the CRM's own records.",
    impact: "The team works the right leads first.",
    aliases: ["ai crm", "lead scoring", "ai insights", "smart crm", "ai assistant"],
  },
  {
    id: "dashboards-reports",
    label: "Dashboards & Reports",
    href: "/solutions/crm/dashboards-reports",
    kind: "solution",
    group: "CRM",
    summary:
      "Live dashboards and scheduled reports — sales, sources, team performance, conversion and revenue, without building a sheet each month.",
    problem: "Reporting is a manual export every month, and by the time it is ready the number has moved.",
    solution: "Role-wise dashboards and automated reports built on live CRM data.",
    impact: "Decisions made on current numbers instead of last month's sheet.",
    aliases: ["dashboard", "reports", "analytics", "mis", "reporting"],
  },
];

const INDUSTRIES: { slug: string; label: string; summary: string; aliases: string[] }[] = [
  {
    slug: "healthcare",
    label: "Healthcare",
    summary:
      "CRM, websites and apps for clinics, hospitals and diagnostic chains — appointments, patient records, reminders and follow-up care.",
    aliases: ["hospital", "clinic", "doctor", "patient", "medical", "diagnostic"],
  },
  {
    slug: "real-estate-crm",
    label: "Real Estate",
    summary:
      "CRM for builders, brokers and property teams — enquiry capture, site visits, inventory, broker tracking and booking follow-up.",
    aliases: ["property", "builder", "broker", "realty", "flats", "site visit"],
  },
  {
    slug: "education-crm",
    label: "Education",
    summary:
      "CRM for institutes, coaching centres and ed-tech — admissions enquiries, counsellor follow-up, batches, fees and parent communication.",
    aliases: ["school", "college", "coaching", "institute", "admission", "student", "edtech"],
  },
  {
    slug: "finance-crm",
    label: "Finance",
    summary:
      "CRM for lenders, advisors and finance teams — lead qualification, document collection, approval stages and compliance-friendly records.",
    aliases: ["loan", "lending", "nbfc", "financial", "advisor", "wealth"],
  },
  {
    slug: "insurance-crm",
    label: "Insurance",
    summary:
      "CRM for agencies and brokers — policy pipelines, renewals, claim follow-up and agent performance.",
    aliases: ["policy", "renewal", "claim", "agent", "broker"],
  },
  {
    slug: "retail-crm",
    label: "Retail",
    summary:
      "CRM and commerce systems for retail — customers, offers, loyalty, outlets and repeat-purchase follow-up.",
    aliases: ["shop", "store", "outlet", "loyalty", "pos"],
  },
  {
    slug: "ecommerce-crm",
    label: "Ecommerce",
    summary:
      "CRM and automation for online sellers — orders, abandoned carts, returns, customer support and repeat buyers.",
    aliases: ["online store", "cart", "orders", "d2c", "shopify"],
  },
  {
    slug: "manufacturing-crm",
    label: "Manufacturing",
    summary:
      "CRM for manufacturers and distributors — enquiries, quotations, dealer networks, dispatch and payment follow-up.",
    aliases: ["factory", "production", "dealer", "distributor", "quotation", "industrial"],
  },
  {
    slug: "automobile-crm",
    label: "Automobile",
    summary:
      "CRM for dealerships and service centres — test drives, bookings, service reminders and insurance renewals.",
    aliases: ["car", "dealership", "showroom", "vehicle", "service centre", "auto"],
  },
  {
    slug: "travel-crm",
    label: "Travel",
    summary:
      "CRM for travel companies — enquiries, itineraries, quotations, bookings and payment follow-up.",
    aliases: ["tour", "tourism", "itinerary", "holiday", "package", "booking"],
  },
  {
    slug: "service-business-crm",
    label: "Service Business",
    summary:
      "CRM for service companies — enquiries, scheduling, field teams, job status and recurring work.",
    aliases: ["agency", "field service", "maintenance", "contractor", "scheduling"],
  },
];

const industryTopics: SiteTopic[] = INDUSTRIES.map((industry) => ({
  id: industry.slug,
  label: industry.label,
  href: `/industries/${industry.slug}`,
  kind: "industry",
  group: "Industries",
  summary: industry.summary,
  aliases: [industry.label, `${industry.label} crm`, ...industry.aliases],
}));

const pageTopics: SiteTopic[] = [
  {
    id: "about",
    label: "About HNX",
    href: "/about",
    kind: "page",
    group: "Company",
    summary:
      "HNX Solutions builds websites, mobile apps, custom CRM, SaaS platforms and AI automation for businesses that want systems they own rather than tools they rent.",
    aliases: ["about", "who are you", "about hnx", "company", "team", "about us"],
  },
  {
    id: "services",
    label: "Services",
    href: "/services",
    kind: "page",
    group: "Company",
    summary:
      "Every service in one place, grouped as Development, Automation, Cloud & DevOps, and Design & Growth, each with its own packages and starting price.",
    aliases: ["services", "what do you offer", "service list", "all services"],
  },
  {
    id: "solutions",
    label: "Solutions",
    href: "/solutions",
    kind: "page",
    group: "Company",
    summary:
      "Solutions are the specific outcomes we build, grouped under CRM, Web & SaaS, Mobile Apps, AI & Automation, Cloud & DevOps, and Design & Growth. Each one starts from a business problem rather than a technology.",
    aliases: ["solutions", "solution tab", "what solutions", "solutions page"],
  },
  {
    id: "industries",
    label: "Industries",
    href: "/industries",
    kind: "page",
    group: "Company",
    summary:
      "Industry-specific builds — healthcare, real estate, education, finance, insurance, retail, ecommerce, manufacturing, automobile, travel and service businesses.",
    aliases: ["industries", "sectors", "verticals", "which industries"],
  },
  {
    id: "portfolio",
    label: "Portfolio",
    href: "/portfolio",
    kind: "page",
    group: "Company",
    summary: "Past work — the systems we have built, what the client needed, and what changed after launch.",
    aliases: ["portfolio", "past work", "case study", "projects", "examples", "clients"],
  },
  {
    id: "pricing",
    label: "Pricing",
    href: "/pricing",
    kind: "page",
    group: "Company",
    summary:
      "Package pricing for each service, with what is included at every tier. Final cost depends on scope, integrations and complexity.",
    aliases: ["pricing", "price list", "packages", "plans", "rates"],
  },
  {
    id: "roi-calculator",
    label: "ROI Calculator",
    href: "/roi-calculator",
    kind: "page",
    group: "Company",
    summary:
      "A calculator that estimates what automation and a CRM could save you, based on your team size and the hours going into manual work.",
    aliases: ["roi", "calculator", "savings", "return on investment"],
  },
  {
    id: "blog",
    label: "Blog",
    href: "/blog",
    kind: "page",
    group: "Company",
    summary: "Articles on CRM, automation, websites and growth, written around problems Indian businesses actually run into.",
    aliases: ["blog", "articles", "resources", "guides", "insights"],
  },
  {
    id: "contact",
    label: "Contact",
    href: "/contact",
    kind: "page",
    group: "Company",
    summary: "Book a free consultation, or reach the team on phone, WhatsApp or email.",
    aliases: ["contact", "reach you", "get in touch", "consultation", "book a call"],
  },
];

export const SITE_TOPICS: SiteTopic[] = [
  ...serviceTopics,
  ...crmTopics,
  ...solutionTopics,
  ...industryTopics,
  ...pageTopics,
];

export const SOLUTION_GROUPS = [
  "CRM",
  "Web & SaaS",
  "Mobile Apps",
  "AI & Automation",
  "Cloud & DevOps",
  "Design & Growth",
] as const;

export function getTopicsByGroup(group: string) {
  return SITE_TOPICS.filter((topic) => topic.group === group);
}
