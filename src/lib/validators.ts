import { z } from "zod";

/**
 * The budget bands offered on the contact form.
 *
 * They used to run from "Under ₹1,000" to "₹15,000+", which was below the
 * starting price of every single thing HNX sells — a landing page starts at
 * ₹20,000 and a custom CRM at ₹1,20,000 — so every enquiry arrived tagged with
 * a budget nobody could deliver against, and a serious buyer had no way to say
 * so. The bands now straddle the real starting prices in src/data/services.ts.
 *
 * Both contact forms and this schema read the list from here. Keeping three
 * copies in step by hand is what let them drift in the first place.
 */
export const BUDGET_OPTIONS = [
  "Under ₹25,000",
  "₹25,000 - ₹75,000",
  "₹75,000 - ₹1,50,000",
  "₹1,50,000 - ₹3,00,000",
  "₹3,00,000+",
  "Not sure yet",
] as const;

export const contactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  projectType: z.enum([
    "Web Application",
    "SaaS Platform",
    "Mobile App",
    "Custom CRM Systems",
    "AI & Automation",
    "Workflow Automation",
    "Industry CRM Systems",
    "Cloud Solutions",
    "UI/UX Design",
    "Full-Stack Solution",
    "Other",
  ]),
  budget: z.enum(BUDGET_OPTIONS).optional(),
  message: z.string().min(10, "Message must be at least 10 characters").max(2000),
});

export type ContactFormData = z.infer<typeof contactSchema>;
