"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import {
  FaBell,
  FaBirthdayCake,
  FaCalendarCheck,
  FaChartLine,
  FaCheckCircle,
  FaCreditCard,
  FaEnvelope,
  FaFileAlt,
  FaFileInvoice,
  FaFlask,
  FaGoogle,
  FaHubspot,
  FaMailchimp,
  FaMicrosoft,
  FaMousePointer,
  FaPaperPlane,
  FaPuzzlePiece,
  FaRobot,
  FaSalesforce,
  FaSearch,
  FaSlack,
  FaTasks,
  FaUserCheck,
  FaUsers,
  FaWhatsapp,
} from "react-icons/fa";
import {
  HiArrowRight,
  HiCheck,
  HiChevronDown,
  HiClock,
  HiCog,
  HiLightningBolt,
  HiSparkles,
} from "react-icons/hi";

type ExpandablePanel = "integrations" | "templates" | "workflows" | null;

const sectionFade: Variants = {
  hidden: { opacity: 0, y: 26 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: "easeOut" },
  },
};

const cardFade: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.45, ease: "easeOut" },
  },
};

const integrations = [
  { name: "Slack", Icon: FaSlack },
  { name: "Google Workspace", Icon: FaGoogle },
  { name: "Microsoft 365", Icon: FaMicrosoft },
  { name: "Salesforce", Icon: FaSalesforce },
  { name: "HubSpot", Icon: FaHubspot },
  { name: "Notion", Icon: FaFileAlt },
  { name: "Airtable", Icon: FaTasks },
  { name: "Dropbox", Icon: FaFileAlt },
];

const moreIntegrations = [
  {
    title: "CRM & Sales",
    items: ["HubSpot", "Salesforce", "Zoho CRM", "Pipedrive", "LeadSquared"],
  },
  {
    title: "Communication",
    items: ["WhatsApp", "Gmail", "Outlook", "Slack", "Microsoft Teams"],
  },
  {
    title: "Data & Sheets",
    items: ["Google Sheets", "Airtable", "Excel", "Notion", "CSV Imports"],
  },
  {
    title: "Business Ops",
    items: ["Invoices", "Payments", "Appointments", "Tasks", "Approvals"],
  },
];

const templateCards = [
  {
    title: "New Lead Slack Alert",
    description: "Get instant Slack notifications when new leads come in.",
    users: "12.4K",
    rating: "4.8",
    from: FaUserCheck,
    to: FaSlack,
    tint: "from-emerald-50 via-white to-white",
  },
  {
    title: "Form to Email Pipeline",
    description: "Capture form responses and send personalized emails.",
    users: "8.7K",
    rating: "4.7",
    from: FaFileAlt,
    to: FaEnvelope,
    tint: "from-fuchsia-50 via-white to-white",
  },
  {
    title: "Sync Salesforce to Sheets",
    description: "Automatically sync key CRM data to reporting sheets.",
    users: "9.1K",
    rating: "4.9",
    from: FaSalesforce,
    to: FaFileAlt,
    tint: "from-sky-50 via-white to-white",
  },
  {
    title: "Order Notifications",
    description: "Send order updates to Slack for your operations team.",
    users: "6.3K",
    rating: "4.9",
    from: FaFileInvoice,
    to: FaSlack,
    tint: "from-amber-50 via-white to-white",
  },
  {
    title: "Event Reminder Flow",
    description: "Send automated event reminders before your events.",
    users: "5.2K",
    rating: "4.6",
    from: FaCalendarCheck,
    to: FaMailchimp,
    tint: "from-lime-50 via-white to-white",
  },
];

const moreTemplates = [
  {
    title: "Sales Templates",
    description: "Lead capture, lead scoring, follow-ups, pipeline updates.",
    Icon: FaUserCheck,
  },
  {
    title: "Support Templates",
    description: "Ticket alerts, SLA reminders, feedback requests.",
    Icon: FaBell,
  },
  {
    title: "Finance Templates",
    description: "Invoice reminders, payment tracking, approval flows.",
    Icon: FaFileInvoice,
  },
  {
    title: "Operations Templates",
    description: "Task assignment, team handoffs, daily reporting.",
    Icon: FaTasks,
  },
  {
    title: "Marketing Templates",
    description: "Review requests, WhatsApp nudges, campaign reminders.",
    Icon: FaWhatsapp,
  },
  {
    title: "HR Templates",
    description: "Onboarding, birthdays, announcements, internal requests.",
    Icon: FaBirthdayCake,
  },
];

const benefitCards = [
  {
    title: "No code, all power",
    description: "Build complex workflows visually. No developers required.",
    Icon: HiLightningBolt,
    color: "text-blue-500",
  },
  {
    title: "Connect anything",
    description: "Integrate with your favorite apps and unlock automations.",
    Icon: FaPuzzlePiece,
    color: "text-emerald-500",
  },
  {
    title: "Smart automation",
    description: "Use logic, conditions, and AI to make smarter decisions.",
    Icon: FaRobot,
    color: "text-sky-500",
  },
  {
    title: "Built for teams",
    description: "Collaborate in real time, share workflows, and stay aligned.",
    Icon: FaUsers,
    color: "text-cyan-500",
  },
  {
    title: "Optimize & scale",
    description: "Track performance, iterate fast, and scale what works.",
    Icon: FaChartLine,
    color: "text-violet-500",
  },
];

const metricCards = [
  { label: "Workflow Runs", value: "24,562", change: "+18.6%" },
  { label: "Tasks Automated", value: "98,341", change: "+23.4%" },
  { label: "Time Saved", value: "1,248 hrs", change: "+31.7%" },
  { label: "Errors Prevented", value: "2,153", change: "+15.2%" },
];

const testimonials = [
  {
    name: "Aarav Sharma",
    role: "Operations Head, Chandigarh",
    avatar: "AS",
    accent: "from-blue-500 to-cyan-400",
    quote:
      "Workflow Lab helped us automate lead reminders and team follow-ups. Our manual work dropped from day one.",
  },
  {
    name: "Priya Mehta",
    role: "Founder, Delhi NCR",
    avatar: "PM",
    accent: "from-fuchsia-500 to-pink-400",
    quote:
      "The workflow templates are practical. We selected the flow, got it connected, and our CRM started working smarter.",
  },
  {
    name: "Rohan Malhotra",
    role: "Sales Manager, Mohali",
    avatar: "RM",
    accent: "from-emerald-500 to-teal-400",
    quote:
      "The best part is speed. We did not need a full rebuild. HNX added the workflow to our system quickly.",
  },
];

const launchingSoonWorkflows = [
  {
    title: "Birthday Wish Workflow",
    description: "Send personalized birthday wishes automatically.",
    price: "₹1,000",
    Icon: FaBirthdayCake,
    tint: "from-pink-50 via-white to-white",
    color: "text-pink-500",
  },
  {
    title: "Lead Follow-up Workflow",
    description: "Follow up with new leads automatically.",
    price: "₹1,500",
    Icon: FaUserCheck,
    tint: "from-blue-50 via-white to-white",
    color: "text-blue-500",
  },
  {
    title: "Invoice Reminder Workflow",
    description: "Send invoice reminders and track payments.",
    price: "₹1,200",
    Icon: FaFileInvoice,
    tint: "from-orange-50 via-white to-white",
    color: "text-orange-500",
  },
  {
    title: "Appointment Reminder Workflow",
    description: "Reduce no-shows with smart appointment reminders.",
    price: "₹1,300",
    Icon: FaCalendarCheck,
    tint: "from-violet-50 via-white to-white",
    color: "text-violet-500",
  },
  {
    title: "Review Request Workflow",
    description: "Request reviews and boost your online reputation.",
    price: "₹900",
    Icon: FaBell,
    tint: "from-yellow-50 via-white to-white",
    color: "text-yellow-500",
  },
  {
    title: "Customer Re-engagement Workflow",
    description: "Re-engage inactive customers and win them back.",
    price: "₹1,800",
    Icon: FaWhatsapp,
    tint: "from-cyan-50 via-white to-white",
    color: "text-cyan-500",
  },
];

const moreWorkflows = [
  {
    title: "Missed Call Follow-up",
    price: "₹1,400",
    description: "Auto-create follow-up tasks when calls are missed.",
  },
  {
    title: "Payment Pending Reminder",
    price: "₹1,200",
    description: "Remind customers and internal team about pending payments.",
  },
  {
    title: "Daily Team Summary",
    price: "₹1,600",
    description: "Send daily task and lead summaries to managers.",
  },
  {
    title: "New Customer Welcome",
    price: "₹1,000",
    description: "Send welcome email/WhatsApp after customer creation.",
  },
  {
    title: "Inactive Lead Revival",
    price: "₹1,900",
    description: "Reopen cold leads with planned messages and reminders.",
  },
  {
    title: "Manager Approval Flow",
    price: "₹1,700",
    description: "Route discounts, quotes, and approvals to managers.",
  },
];

const howItWorks = [
  {
    title: "Go to Workflow",
    description: "Browse ready-made workflows in our store.",
    Icon: FaSearch,
  },
  {
    title: "Select",
    description: "Pick the workflow that fits your business need.",
    Icon: FaMousePointer,
  },
  {
    title: "Buy",
    description: "Complete payment securely.",
    Icon: FaCreditCard,
  },
  {
    title: "Added within 1 hour",
    description: "HNX adds it to your CRM or system and makes it ready to run.",
    Icon: FaCheckCircle,
  },
];

const faqs = [
  {
    question: "What is Workflow Lab?",
    answer:
      "Workflow Lab is a ready-made automation marketplace for HNX systems. You can browse workflows like birthday wishes, lead follow-ups, invoice reminders, appointment reminders, review requests, and customer re-engagement flows. Once selected and purchased, the workflow can be connected to your CRM, portal, or business system.",
  },
  {
    question: "Do I need coding experience?",
    answer:
      "No. The idea is simple: you choose the workflow, we handle the technical setup. You do not need to write code, configure APIs, or understand automation logic. HNX checks your CRM/system compatibility and activates the workflow for you.",
  },
  {
    question: "Can I try Workflow Lab for free?",
    answer:
      "For some workflows, we can provide a demo or preview flow before activation. Paid workflows are one-time add-ons, and future workflows can be launched as quick-install modules for your CRM or business system.",
  },
  {
    question: "How secure is my data?",
    answer:
      "Workflows are connected only to the systems needed for that automation. HNX can configure access based on your CRM roles, permissions, and existing business rules. Sensitive actions such as payments, customer data, and documents can be restricted to approved users.",
  },
];

function ExpandButton({
  isOpen,
  children,
  onClick,
}: {
  isOpen: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-black text-blue-600 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:bg-blue-50"
    >
      {children}
      <HiChevronDown
        className={`transition-transform duration-300 ${
          isOpen ? "rotate-180" : ""
        }`}
      />
    </button>
  );
}

function ExpandableBlock({
  isOpen,
  children,
}: {
  isOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {isOpen ? (
        <motion.div
          initial={{ opacity: 0, height: 0, y: -8 }}
          animate={{ opacity: 1, height: "auto", y: 0 }}
          exit={{ opacity: 0, height: 0, y: -8 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function MiniWorkflowCanvas() {
  const nodes = [
    {
      label: "New User",
      sub: "Trigger",
      Icon: FaUserCheck,
      className: "left-[8%] top-[38%]",
    },
    {
      label: "Send Welcome Email",
      sub: "Action",
      Icon: FaEnvelope,
      className: "left-[33%] top-[38%]",
    },
    {
      label: "Create Account",
      sub: "Action",
      Icon: FaUsers,
      className: "left-[66%] top-[18%]",
    },
    {
      label: "Plan = Pro?",
      sub: "Condition",
      Icon: FaPuzzlePiece,
      className: "left-[53%] top-[56%]",
    },
    {
      label: "Send Bonus Guide",
      sub: "Action",
      Icon: FaBirthdayCake,
      className: "left-[75%] top-[48%]",
    },
    {
      label: "Send Upgrade Email",
      sub: "Action",
      Icon: FaEnvelope,
      className: "left-[68%] top-[73%]",
    },
  ];

  return (
    <div className="relative h-[18rem] overflow-hidden rounded-[1.65rem] border border-blue-100 bg-white shadow-[0_22px_70px_rgba(37,99,235,0.12)] sm:h-[21rem] lg:h-[22.5rem]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_22%,rgba(20,184,166,0.08),transparent_25%),radial-gradient(circle_at_88%_8%,rgba(37,99,235,0.08),transparent_28%)]" />
      <div
        className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.08)_1px,transparent_1px)]"
        style={{ backgroundSize: "22px 22px" }}
      />

      <div className="relative z-10 flex items-center justify-between border-b border-blue-50 bg-white/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="text-sm font-black text-slate-900">
            Onboarding Flow
          </span>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-black text-blue-600">
            Draft
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-lg border border-blue-100 px-3 py-1.5 text-xs font-black text-blue-500"
          >
            Share
          </button>
          <button
            type="button"
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-black text-white"
          >
            Publish
          </button>
        </div>
      </div>

      <div className="absolute left-4 top-20 z-20 hidden w-10 flex-col items-center gap-3 rounded-2xl border border-slate-100 bg-white/85 py-3 shadow-sm backdrop-blur-md sm:flex">
        {[FaMousePointer, FaPuzzlePiece, HiCog, FaEnvelope, HiClock].map(
          (Icon, index) => (
            <Icon key={index} className="text-xs text-slate-400" />
          ),
        )}
      </div>

      <svg className="absolute inset-0 z-0 h-full w-full" viewBox="0 0 100 100">
        <path
          d="M22 48 C29 48 31 48 36 48"
          fill="none"
          stroke="#93c5fd"
          strokeWidth="0.5"
        />
        <path
          d="M48 48 C56 48 58 31 66 31"
          fill="none"
          stroke="#5eead4"
          strokeWidth="0.5"
        />
        <path
          d="M49 51 C53 55 54 59 57 64"
          fill="none"
          stroke="#c4b5fd"
          strokeWidth="0.5"
        />
        <path
          d="M66 63 C72 62 73 56 78 56"
          fill="none"
          stroke="#5eead4"
          strokeWidth="0.5"
        />
        <path
          d="M62 68 C66 73 69 78 75 78"
          fill="none"
          stroke="#fca5a5"
          strokeWidth="0.5"
        />
      </svg>

      {nodes.map(({ label, sub, Icon, className }, index) => (
        <motion.div
          key={label}
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.42, delay: index * 0.06 }}
          className={`absolute z-10 w-[8.8rem] rounded-xl border border-slate-100 bg-white p-3 shadow-[0_10px_32px_rgba(15,23,42,0.08)] lg:w-[9.3rem] ${className}`}
        >
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="text-sm" />
            </span>
            <div>
              <p className="text-xs font-black text-slate-900">{label}</p>
              <p className="text-[10px] text-slate-400">{sub}</p>
            </div>
          </div>
        </motion.div>
      ))}

      <div className="absolute bottom-5 left-8 h-12 w-16 rounded-xl border border-blue-100 bg-blue-50/60" />
    </div>
  );
}

export default function WorkflowLabPreview() {
  const [openFaq, setOpenFaq] = useState(0);
  const [openPanel, setOpenPanel] = useState<ExpandablePanel>(null);

  const togglePanel = (panel: ExpandablePanel) => {
    setOpenPanel((current) => (current === panel ? null : panel));
  };

  return (
    <main className="min-h-screen overflow-hidden bg-[#fbfdff] text-slate-950">
      <section className="relative overflow-hidden px-4 pb-8 pt-6 sm:px-6 lg:px-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_8%_14%,rgba(20,184,166,0.13),transparent_20%),radial-gradient(circle_at_82%_18%,rgba(37,99,235,0.13),transparent_22%),linear-gradient(180deg,rgba(239,246,255,0.86),rgba(255,255,255,0))]" />

        <FaPaperPlane className="pointer-events-none absolute right-10 top-24 hidden text-6xl text-blue-400/70 lg:block" />
        <HiSparkles className="pointer-events-none absolute right-20 top-72 hidden text-4xl text-emerald-400/70 lg:block" />

        <div className="relative mx-auto max-w-[1280px]">
          <div className="grid items-center gap-9 pb-8 pt-5 lg:grid-cols-[0.82fr_1.18fr] lg:pb-10 lg:pt-8">
            <motion.div
              variants={sectionFade}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, amount: 0.3 }}
              className="relative z-10"
            >
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-4 py-2 text-xs font-black text-emerald-600 ring-1 ring-emerald-100">
                Design • Automate • Scale
              </span>

              <h1 className="mt-6 max-w-xl text-4xl font-black leading-[1.05] tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
                Build workflows that{" "}
                <span className="relative inline-block text-blue-600">
                  work for you.
                  <span className="absolute -bottom-1.5 left-0 h-1.5 w-full rounded-full bg-emerald-300/70" />
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-8 text-slate-600 sm:text-lg">
                Workflow Lab helps teams design, automate, and optimize
                processes without code. Connect your apps, reduce manual work,
                and move faster together.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="#launching-soon"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-black text-white shadow-[0_16px_35px_rgba(37,99,235,0.22)] transition hover:-translate-y-1 hover:bg-blue-700"
                >
                  Start free trial
                  <HiArrowRight />
                </Link>

                <Link
                  href="#templates"
                  className="inline-flex items-center justify-center rounded-xl border border-blue-100 bg-white px-6 py-3.5 text-sm font-black text-blue-600 shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:bg-blue-50"
                >
                  Explore templates
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap gap-5 text-xs font-bold text-slate-500">
                {[
                  "No credit card required",
                  "14-day free trial",
                  "Cancel anytime",
                ].map((item) => (
                  <span key={item} className="inline-flex items-center gap-2">
                    <HiCheck className="text-emerald-500" />
                    {item}
                  </span>
                ))}
              </div>
            </motion.div>

            <motion.div
              variants={sectionFade}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, amount: 0.3 }}
            >
              <MiniWorkflowCanvas />
            </motion.div>
          </div>
        </div>
      </section>

      <motion.section
        id="integrations"
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.2 }}
        className="border-y border-blue-50 bg-white/85 py-7"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <p className="text-center text-sm font-black text-slate-500">
            Connect with 100+ apps you already use
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-5">
            {integrations.map(({ name, Icon }, index) => (
              <motion.div
                key={name}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: index * 0.04 }}
                whileHover={{ y: -3 }}
                className="flex items-center gap-2 text-sm font-black text-slate-700"
              >
                <Icon className="text-lg text-blue-600" />
                {name}
              </motion.div>
            ))}
          </div>

          <div className="mt-5 text-center">
            <ExpandButton
              isOpen={openPanel === "integrations"}
              onClick={() => togglePanel("integrations")}
            >
              View all integrations
            </ExpandButton>
          </div>

          <ExpandableBlock isOpen={openPanel === "integrations"}>
            <div className="mt-6 grid gap-4 rounded-[1.5rem] border border-blue-100 bg-blue-50/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
              {moreIntegrations.map((group) => (
                <div
                  key={group.title}
                  className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
                >
                  <h3 className="text-sm font-black text-slate-950">
                    {group.title}
                  </h3>
                  <div className="mt-4 space-y-2">
                    {group.items.map((item) => (
                      <div
                        key={item}
                        className="flex items-center gap-2 text-sm font-bold text-slate-600"
                      >
                        <HiCheck className="text-emerald-500" />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </ExpandableBlock>
        </div>
      </motion.section>

      <motion.section
        id="templates"
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.15 }}
        className="py-12 sm:py-14"
      >
        <div className="mx-auto max-w-[1280px] rounded-[2rem] bg-blue-50/45 px-4 py-9 sm:px-6 lg:px-8">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                Start with a template. Make it yours.
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Explore proven workflows from our community and customize in
                minutes.
              </p>
            </div>

            <ExpandButton
              isOpen={openPanel === "templates"}
              onClick={() => togglePanel("templates")}
            >
              Browse all templates
            </ExpandButton>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {templateCards.map(
              (
                {
                  title,
                  description,
                  users,
                  rating,
                  from: From,
                  to: To,
                  tint,
                },
                index,
              ) => (
                <motion.article
                  key={title}
                  variants={cardFade}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true }}
                  transition={{ duration: 0.42, delay: index * 0.05 }}
                  whileHover={{ y: -6 }}
                  className={`rounded-2xl border border-slate-100 bg-gradient-to-br ${tint} p-5 shadow-sm transition hover:shadow-[0_18px_40px_rgba(15,23,42,0.08)]`}
                >
                  <div className="mb-5 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-emerald-500 shadow-sm">
                      <From />
                    </span>
                    <HiArrowRight className="text-slate-300" />
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-blue-500 shadow-sm">
                      <To />
                    </span>
                  </div>

                  <h3 className="text-sm font-black text-slate-950">{title}</h3>
                  <p className="mt-2 min-h-[3rem] text-xs leading-5 text-slate-500">
                    {description}
                  </p>

                  <div className="mt-4 flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>👥 {users}</span>
                    <span>⭐ {rating}</span>
                  </div>
                </motion.article>
              ),
            )}
          </div>

          <ExpandableBlock isOpen={openPanel === "templates"}>
            <div className="mt-6 grid gap-4 rounded-[1.5rem] border border-blue-100 bg-white/75 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {moreTemplates.map(({ title, description, Icon }) => (
                <div
                  key={title}
                  className="group rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(15,23,42,0.07)]"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="text-xl" />
                  </span>
                  <h3 className="mt-4 text-sm font-black text-slate-950">
                    {title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    {description}
                  </p>
                  <Link
                    href="/contact"
                    className="mt-4 inline-flex items-center gap-1 text-sm font-black text-blue-600"
                  >
                    Request template
                    <HiArrowRight />
                  </Link>
                </div>
              ))}
            </div>
          </ExpandableBlock>
        </div>
      </motion.section>

      <motion.section
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.2 }}
        className="pb-12"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <h2 className="mb-6 text-xl font-black text-slate-950">
            Why teams love Workflow Lab
          </h2>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {benefitCards.map(({ title, description, Icon, color }, index) => (
              <motion.div
                key={title}
                variants={cardFade}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                transition={{ duration: 0.42, delay: index * 0.05 }}
                whileHover={{ y: -6 }}
                className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition hover:shadow-[0_18px_40px_rgba(15,23,42,0.07)]"
              >
                <Icon className={`text-3xl ${color}`} />
                <h3 className="mt-5 text-sm font-black text-slate-950">
                  {title}
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  {description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      <motion.section
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.18 }}
        className="bg-emerald-50/55 py-12"
      >
        <div className="mx-auto grid max-w-[1280px] gap-8 px-4 sm:px-6 lg:grid-cols-[0.75fr_1.25fr] lg:px-8">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-950">
              Track. Analyze. Improve.
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Real-time insights to help you measure impact and drive results.
            </p>

            <div className="mt-8 overflow-hidden rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
              <div className="mb-4 flex h-3 gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-yellow-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-green-300" />
              </div>

              <div className="grid h-32 grid-cols-[1fr_0.7fr] items-end gap-5">
                <div className="flex h-full items-end gap-2">
                  {[28, 44, 35, 58, 52, 78, 66, 88].map((height, index) => (
                    <motion.span
                      key={index}
                      initial={{ height: 0 }}
                      whileInView={{ height: `${height}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.7, delay: index * 0.04 }}
                      className="w-full rounded-t-lg bg-blue-500/70"
                    />
                  ))}
                </div>

                <div className="flex h-28 w-28 items-center justify-center rounded-full border-[14px] border-blue-500 border-r-emerald-300 border-t-sky-300 text-sm font-black text-blue-600">
                  98%
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {metricCards.map(({ label, value, change }, index) => (
              <motion.div
                key={label}
                variants={cardFade}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                transition={{ duration: 0.42, delay: index * 0.05 }}
                whileHover={{ y: -6 }}
                className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"
              >
                <p className="text-xs font-bold text-slate-500">{label}</p>
                <p className="mt-3 text-2xl font-black text-slate-950">
                  {value}
                </p>
                <p className="mt-2 text-xs font-black text-emerald-500">
                  {change}
                </p>

                <div className="mt-5 h-12 overflow-hidden">
                  <svg viewBox="0 0 140 45" className="h-full w-full">
                    <path
                      d="M2 36 C18 20 26 32 40 22 C54 12 64 26 78 16 C95 3 106 20 120 12 C130 7 135 8 138 5"
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      <motion.section
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.16 }}
        className="py-12"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <h2 className="mb-7 text-center text-xl font-black text-slate-950">
            Loved by teams around India
          </h2>

          <div className="grid gap-5 md:grid-cols-3">
            {testimonials.map(({ name, role, quote, avatar, accent }, index) => (
              <motion.article
                key={name}
                variants={cardFade}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true }}
                transition={{ duration: 0.42, delay: index * 0.06 }}
                whileHover={{ y: -6 }}
                className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition hover:shadow-[0_18px_40px_rgba(15,23,42,0.07)]"
              >
                <div className="mb-5 flex items-center gap-3">
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br ${accent} text-sm font-black text-white shadow-md`}
                  >
                    {avatar}
                  </div>
                  <div>
                    <p className="text-sm font-black text-slate-950">{name}</p>
                    <p className="text-xs text-slate-500">{role}</p>
                  </div>
                </div>

                <p className="text-sm leading-6 text-slate-600">“{quote}”</p>
                <p className="mt-4 text-sm text-amber-400">★★★★★ 5.0</p>
              </motion.article>
            ))}
          </div>

          <div className="mt-5 flex justify-center gap-2">
            <span className="h-2 w-6 rounded-full bg-blue-600" />
            <span className="h-2 w-2 rounded-full bg-blue-200" />
            <span className="h-2 w-2 rounded-full bg-blue-200" />
          </div>
        </div>
      </motion.section>

      <motion.section
        id="launching-soon"
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.12 }}
        className="pb-14"
      >
        <div className="mx-auto max-w-[1280px] rounded-[2rem] border border-blue-100 bg-white px-4 py-10 shadow-[0_20px_60px_rgba(15,23,42,0.05)] sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-black text-violet-600">
                <HiSparkles />
                Launching Soon
              </span>
              <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                Ready-made workflows you can buy and deploy fast.
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                Select a workflow, buy it, and HNX will add it to your CRM or
                business system within 1 hour.
              </p>
            </div>

            <ExpandButton
              isOpen={openPanel === "workflows"}
              onClick={() => togglePanel("workflows")}
            >
              View all workflows
            </ExpandButton>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {launchingSoonWorkflows.map(
              ({ title, description, price, Icon, tint, color }, index) => (
                <motion.article
                  key={title}
                  variants={cardFade}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true }}
                  transition={{ duration: 0.42, delay: index * 0.04 }}
                  whileHover={{ y: -7 }}
                  className={`rounded-2xl border border-slate-100 bg-gradient-to-br ${tint} p-5 text-center shadow-sm transition hover:shadow-[0_18px_40px_rgba(15,23,42,0.08)]`}
                >
                  <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm">
                    <Icon className={`text-3xl ${color}`} />
                  </span>

                  <span className="mt-4 inline-flex rounded-full bg-violet-50 px-3 py-1 text-[10px] font-black text-violet-500">
                    Launching Soon
                  </span>

                  <h3 className="mt-4 min-h-[2.5rem] text-sm font-black text-slate-950">
                    {title}
                  </h3>
                  <p className="mt-2 min-h-[3.2rem] text-xs leading-5 text-slate-500">
                    {description}
                  </p>
                  <p className="mt-4 text-xl font-black text-slate-950">
                    {price}
                  </p>

                  <Link
                    href={`/contact?workflow=${encodeURIComponent(title)}`}
                    className="mt-5 inline-flex w-full items-center justify-center rounded-xl border border-blue-100 bg-white px-4 py-3 text-xs font-black text-blue-600 transition hover:bg-blue-50"
                  >
                    View Workflow
                  </Link>
                </motion.article>
              ),
            )}
          </div>

          <ExpandableBlock isOpen={openPanel === "workflows"}>
            <div className="mt-6 grid gap-4 rounded-[1.5rem] border border-blue-100 bg-blue-50/45 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {moreWorkflows.map((workflow) => (
                <div
                  key={workflow.title}
                  className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(15,23,42,0.07)]"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-black text-slate-950">
                        {workflow.title}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-slate-500">
                        {workflow.description}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-sm font-black text-blue-600 shadow-sm">
                      {workflow.price}
                    </span>
                  </div>
                  <Link
                    href={`/contact?workflow=${encodeURIComponent(
                      workflow.title,
                    )}`}
                    className="mt-5 inline-flex items-center gap-1 text-sm font-black text-blue-600"
                  >
                    Request this workflow
                    <HiArrowRight />
                  </Link>
                </div>
              ))}
            </div>
          </ExpandableBlock>

          <div className="mt-8 rounded-2xl border border-blue-100 bg-white p-5">
            <h3 className="text-lg font-black text-slate-950">How it works</h3>

            <div className="mt-5 grid gap-4 lg:grid-cols-4">
              {howItWorks.map(({ title, description, Icon }, index) => (
                <motion.div
                  key={title}
                  variants={cardFade}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true }}
                  transition={{ duration: 0.42, delay: index * 0.06 }}
                  className="relative"
                >
                  <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <Icon className="text-2xl" />
                    </span>
                    <h4 className="mt-4 text-sm font-black text-slate-950">
                      {title}
                    </h4>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {description}
                    </p>
                  </div>

                  {index < howItWorks.length - 1 ? (
                    <div className="absolute -right-4 top-1/2 hidden h-px w-8 border-t border-dashed border-blue-300 lg:block" />
                  ) : null}
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </motion.section>

      <motion.section
        id="faq"
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.15 }}
        className="pb-12"
      >
        <div className="mx-auto grid max-w-[1280px] gap-8 rounded-[2rem] bg-blue-50/60 px-4 py-10 sm:px-6 lg:grid-cols-[0.8fr_1.2fr_0.7fr] lg:px-8">
          <div>
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-white text-5xl text-blue-600 shadow-sm">
              <FaFlask />
            </div>
            <h2 className="mt-5 text-xl font-black text-slate-950">
              Questions? We’re here to help.
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Find answers, understand activation, or reach out to the HNX team.
            </p>
            <Link
              href="/contact"
              className="mt-5 inline-flex rounded-xl border border-blue-100 bg-white px-5 py-3 text-sm font-black text-blue-600"
            >
              Visit Help Center
            </Link>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, index) => {
              const isOpen = openFaq === index;

              return (
                <button
                  key={faq.question}
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : index)}
                  className="w-full rounded-xl border border-slate-100 bg-white px-5 py-4 text-left shadow-sm transition hover:border-blue-100"
                >
                  <span className="flex items-center justify-between gap-4 text-sm font-black text-slate-900">
                    {faq.question}
                    <HiChevronDown
                      className={`shrink-0 text-blue-500 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>

                  {isOpen ? (
                    <motion.span
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      className="mt-3 block text-sm leading-6 text-slate-500"
                    >
                      {faq.answer}
                    </motion.span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="hidden items-end justify-center lg:flex">
            <div className="flex gap-3">
              {[24, 38, 54].map((height, index) => (
                <div
                  key={index}
                  className="relative h-28 w-10 rounded-b-2xl border-4 border-blue-500 bg-emerald-100"
                >
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-b-xl bg-emerald-300"
                    style={{ height: `${height}%` }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.section>

      <motion.section
        variants={sectionFade}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.2 }}
        className="px-4 pb-10 sm:px-6 lg:px-8"
      >
        <div className="mx-auto max-w-[1280px] overflow-hidden rounded-[2rem] bg-blue-600">
          <div className="relative flex flex-col justify-between gap-5 px-6 py-8 text-white md:flex-row md:items-center lg:px-10">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_8%_30%,rgba(255,255,255,0.14),transparent_26%),radial-gradient(circle_at_92%_70%,rgba(20,184,166,0.18),transparent_26%)]" />

            <div className="relative z-10">
              <h2 className="text-2xl font-black">
                Ready to build workflows that move your business forward?
              </h2>
              <p className="mt-2 text-sm text-blue-100">
                Choose a workflow, buy it, and get it connected to your CRM or
                system.
              </p>
            </div>

            <div className="relative z-10 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/contact"
                className="rounded-xl bg-white px-6 py-3 text-sm font-black text-blue-600"
              >
                Start free trial
              </Link>
              <Link
                href="/contact"
                className="rounded-xl border border-white/30 px-6 py-3 text-sm font-black text-white"
              >
                Book a demo
              </Link>
            </div>
          </div>
        </div>
      </motion.section>
    </main>
  );
}