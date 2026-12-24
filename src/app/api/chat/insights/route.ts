import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";

import { connectToDatabase } from "@/lib/mongodb";
import { ChatEvent } from "@/models/ChatEvent";

/**
 * What the assistant is being asked, and how often it has no answer.
 *
 * This site has no admin area and no login, so a page would have been
 * readable by anyone who guessed the path — and the thing it shows is what
 * visitors typed. Hence a shared token, which must be set in the environment
 * for this to respond at all; there is no default and no "disabled" mode that
 * still serves data.
 *
 * The token is posted from a form rather than put in the query string. A URL
 * ends up in server logs, browser history and any referrer header, which is
 * no place for a credential.
 *
 *   CHAT_INSIGHTS_TOKEN   set it, then open /api/chat/insights
 */

export const dynamic = "force-dynamic";

const DEFAULT_DAYS = 30;
const TOP_N = 20;

function tokenMatches(given: string): boolean {
  const expected = process.env.CHAT_INSIGHTS_TOKEN?.trim();
  if (!expected) return false;

  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // Compare in constant time, but only once the lengths agree — timingSafeEqual
  // throws on a mismatch, and the length is not the secret.
  return a.length === b.length && timingSafeEqual(a, b);
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function page(title: string, body: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)}</title>
<style>
  :root{color-scheme:light}
  body{margin:0;padding:32px 20px;background:#f5f7fb;color:#0f214f;
       font:400 15px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif}
  main{max-width:860px;margin:0 auto}
  h1{font-size:22px;margin:0 0 4px}
  h2{font-size:15px;text-transform:uppercase;letter-spacing:.05em;color:#66728f;
     margin:30px 0 10px}
  p.sub{color:#66728f;margin:0 0 24px}
  table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e3e8f0;
        border-radius:10px;overflow:hidden}
  th,td{text-align:left;padding:9px 13px;border-bottom:1px solid #eef1f7;vertical-align:top}
  th{background:#fafbfe;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#66728f}
  tr:last-child td{border-bottom:0}
  td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .cards{display:flex;flex-wrap:wrap;gap:12px}
  .card{flex:1 1 150px;background:#fff;border:1px solid #e3e8f0;border-radius:10px;padding:14px 16px}
  .card b{display:block;font-size:26px;line-height:1.2}
  .card span{color:#66728f;font-size:13px}
  .empty{background:#fff;border:1px solid #e3e8f0;border-radius:10px;padding:16px;color:#66728f}
  form{background:#fff;border:1px solid #e3e8f0;border-radius:10px;padding:20px;max-width:380px}
  input{width:100%;padding:10px 12px;border:1px solid #d7deea;border-radius:8px;font-size:15px;box-sizing:border-box}
  button{margin-top:12px;background:#0891b2;color:#fff;border:0;border-radius:8px;
         padding:10px 20px;font-size:15px;font-weight:700;cursor:pointer}
</style></head><body><main>${body}</main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}

function askForToken(message = ""): Response {
  return page(
    "Chat insights",
    `<h1>Chat insights</h1>
     <p class="sub">What visitors have been asking the assistant.</p>
     ${message ? `<p class="empty">${esc(message)}</p>` : ""}
     <form method="post">
       <label for="token">Access token</label>
       <input id="token" name="token" type="password" autocomplete="off" autofocus>
       <button type="submit">Show</button>
     </form>`,
    message ? 401 : 200,
  );
}

function table(head: string[], rows: string[][], empty: string): string {
  if (rows.length === 0) return `<div class="empty">${esc(empty)}</div>`;

  return `<table><tr>${head
    .map((h, i) => `<th${i > 0 ? ' class="n"' : ""}>${esc(h)}</th>`)
    .join("")}</tr>${rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, i) => `<td${i > 0 ? ' class="n"' : ""}>${esc(cell)}</td>`)
          .join("")}</tr>`,
    )
    .join("")}</table>`;
}

export async function GET() {
  if (!process.env.CHAT_INSIGHTS_TOKEN?.trim()) {
    return page("Not available", "<h1>Not available</h1>", 404);
  }
  return askForToken();
}

export async function POST(req: NextRequest) {
  if (!process.env.CHAT_INSIGHTS_TOKEN?.trim()) {
    return page("Not available", "<h1>Not available</h1>", 404);
  }

  const form = await req.formData().catch(() => null);
  const given = String(form?.get("token") ?? "");

  if (!tokenMatches(given)) {
    return askForToken("That token was not accepted.");
  }

  const since = new Date(Date.now() - DEFAULT_DAYS * 24 * 60 * 60 * 1000);

  try {
    await connectToDatabase();

    const [totals, bySource, topQuestions, unanswered, topTopics] = await Promise.all([
      ChatEvent.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: null,
            turns: { $sum: 1 },
            leads: { $sum: { $cond: ["$leadCaptured", 1, 0] } },
            unresolved: { $sum: { $cond: ["$unresolved", 1, 0] } },
            sessions: { $addToSet: "$sessionId" },
          },
        },
        { $project: { turns: 1, leads: 1, unresolved: 1, sessions: { $size: "$sessions" } } },
      ]),
      ChatEvent.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: "$answeredBy",
            count: { $sum: 1 },
            avgMs: { $avg: "$durationMs" },
          },
        },
        { $sort: { count: -1 } },
      ]),
      ChatEvent.aggregate([
        { $match: { createdAt: { $gte: since }, question: { $ne: "" } } },
        { $group: { _id: { $toLower: "$question" }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: TOP_N },
      ]),
      ChatEvent.aggregate([
        { $match: { createdAt: { $gte: since }, unresolved: true, question: { $ne: "" } } },
        { $group: { _id: { $toLower: "$question" }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: TOP_N },
      ]),
      ChatEvent.aggregate([
        { $match: { createdAt: { $gte: since }, topic: { $nin: [null, ""] } } },
        { $group: { _id: "$topic", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: TOP_N },
      ]),
    ]);

    const t = totals[0] ?? { turns: 0, leads: 0, unresolved: 0, sessions: 0 };
    const pct = (n: number) => (t.turns ? `${Math.round((n / t.turns) * 100)}%` : "—");

    const label: Record<string, string> = {
      site: "Answered from the site",
      bot: "Answered by the hosted bot",
      flow: "Guided lead flow",
      error: "Errored",
    };

    return page(
      "Chat insights",
      `<h1>Chat insights</h1>
       <p class="sub">Last ${DEFAULT_DAYS} days.</p>

       <div class="cards">
         <div class="card"><b>${t.sessions}</b><span>conversations</span></div>
         <div class="card"><b>${t.turns}</b><span>questions asked</span></div>
         <div class="card"><b>${t.leads}</b><span>leads captured</span></div>
         <div class="card"><b>${t.unresolved}</b><span>went unanswered (${pct(t.unresolved)})</span></div>
       </div>

       <h2>Who answered</h2>
       ${table(
         ["Source", "Turns", "Share", "Avg time"],
         bySource.map((row) => [
           label[row._id as string] ?? String(row._id),
           String(row.count),
           pct(row.count),
           `${Math.round(row.avgMs ?? 0)} ms`,
         ]),
         "Nothing recorded yet.",
       )}

       <h2>Questions nobody could answer</h2>
       <p class="sub">The site did not recognise these, and the hosted bot declined. This is the list worth working through.</p>
       ${table(
         ["Question", "Times"],
         unanswered.map((row) => [String(row._id), String(row.count)]),
         "Nothing went unanswered.",
       )}

       <h2>Most asked</h2>
       ${table(
         ["Question", "Times"],
         topQuestions.map((row) => [String(row._id), String(row.count)]),
         "Nothing recorded yet.",
       )}

       <h2>Topics that come up</h2>
       ${table(
         ["Topic", "Turns"],
         topTopics.map((row) => [String(row._id), String(row.count)]),
         "No topic was identified on any turn yet.",
       )}`,
    );
  } catch (error) {
    console.error("Chat insights failed:", error);
    return page("Chat insights", "<h1>Chat insights</h1><div class=\"empty\">Could not read the data just now.</div>", 500);
  }
}
