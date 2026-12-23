import Link from "next/link";
import { Fragment, type ReactNode } from "react";

type ChatBubbleProps = {
  role: "user" | "assistant";
  content: string;
};

/**
 * Paths the assistant is allowed to turn into links: the sections this site
 * actually has. Matching any "/word" would make a link out of a date or a
 * stray slash in the hosted bot's prose, and an anchor that goes nowhere is
 * worse than plain text.
 */
const LINKABLE_PATH =
  /\/(services|solutions|industries|about|portfolio|pricing|blog|contact|roi-calculator)(?:\/[a-z0-9-]+)*/gi;

const WHATSAPP_LINK = /\bwa\.me\/\d{8,15}\b/gi;

function linkify(text: string): ReactNode[] {
  const matches: { start: number; end: number; value: string; href: string }[] = [];

  for (const match of text.matchAll(LINKABLE_PATH)) {
    if (match.index === undefined) continue;
    matches.push({
      start: match.index,
      end: match.index + match[0].length,
      value: match[0],
      href: match[0],
    });
  }

  for (const match of text.matchAll(WHATSAPP_LINK)) {
    if (match.index === undefined) continue;
    matches.push({
      start: match.index,
      end: match.index + match[0].length,
      value: match[0],
      href: `https://${match[0]}`,
    });
  }

  if (!matches.length) return [text];

  matches.sort((a, b) => a.start - b.start);

  const nodes: ReactNode[] = [];
  let cursor = 0;

  matches.forEach((match, index) => {
    if (match.start < cursor) return;

    if (match.start > cursor) {
      nodes.push(text.slice(cursor, match.start));
    }

    const className =
      "font-medium underline decoration-blue-400/60 underline-offset-2 hover:decoration-blue-600";

    nodes.push(
      match.href.startsWith("http") ? (
        <a
          key={`${match.start}-${index}`}
          href={match.href}
          target="_blank"
          rel="noopener noreferrer"
          className={className}
        >
          {match.value}
        </a>
      ) : (
        <Link key={`${match.start}-${index}`} href={match.href} className={className}>
          {match.value}
        </Link>
      )
    );

    cursor = match.end;
  });

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes;
}

export default function ChatBubble({ role, content }: ChatBubbleProps) {
  const isUser = role === "user";

  return (
    <div className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] rounded-2xl px-3 py-2.5 text-[13px] leading-5 shadow-sm sm:max-w-[82%] ${
          isUser
            ? "rounded-br-md bg-linear-to-br from-slate-950 via-indigo-950 to-violet-900 text-white shadow-[0_12px_26px_rgba(79,70,229,0.22)]"
            : "rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-[0_10px_24px_rgba(15,23,42,0.08)] dark:border-white/10 dark:bg-white/10 dark:text-slate-100"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">
          {isUser
            ? content
            : linkify(content).map((node, index) => (
                <Fragment key={index}>{node}</Fragment>
              ))}
        </p>
      </div>
    </div>
  );
}
