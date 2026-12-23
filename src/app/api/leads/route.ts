import { NextRequest, NextResponse } from "next/server";

import { saveLead } from "@/lib/leads/save";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { success: false, error: "Invalid request body" },
      { status: 400 }
    );
  }

  const {
    name,
    email,
    phone,
    projectType,
    budget,
    message,
    chatTranscript,
    submissionKey,
  } = body as Record<string, unknown>;

  if (!name || !email || !projectType || !message) {
    return NextResponse.json(
      {
        success: false,
        error: "Missing required fields",
        required: ["name", "email", "projectType", "message"],
      },
      { status: 400 }
    );
  }

  if (!submissionKey) {
    return NextResponse.json(
      { success: false, error: "submissionKey is required" },
      { status: 400 }
    );
  }

  const result = await saveLead({
    name: String(name),
    email: String(email),
    phone: phone ? String(phone) : "",
    projectType: String(projectType),
    budget: budget ? String(budget) : "",
    message: String(message),
    source: "ai_chat",
    submissionKey: String(submissionKey),
    ipAddress:
      req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "",
    userAgent: req.headers.get("user-agent") || "",
    chatTranscript: Array.isArray(chatTranscript)
      ? (chatTranscript as { role: string; content: string }[])
      : [],
  });

  if (!result.ok) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      message: result.duplicate ? "Lead already submitted" : "Lead saved successfully",
      action: result.duplicate ? "lead_already_saved" : "lead_saved",
      data: result.lead,
    },
    { status: result.duplicate ? 200 : 201 }
  );
}
