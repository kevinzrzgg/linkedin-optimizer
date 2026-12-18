import { Fragment, type ReactNode } from "react";
import Link from "next/link";

/** Approved copy's inline markdown: paragraphs per blank-line block, [text](href) links, **bold**. */
export function copyText(text: string, _ui?: unknown): ReactNode {
  return text.split(/\n\s*\n/).filter(Boolean).map((block, i) => <Fragment key={i}>{block.match(/^(-\s|\d+\.\s)/m) ? listOrParagraph(block) : <p>{inline(block)}</p>}</Fragment>);
}

function listOrParagraph(block: string): ReactNode {
  const ordered = /^\d+\.\s/.test(block);
  const Tag = ordered ? "ol" : "ul";
  const lines = block.split("\n").filter((l) => /^\s*(-|\d+\.)\s/.test(l));
  if (!lines.length) return <p>{inline(block)}</p>;
  return (
    <Tag>
      {lines.map((l, i) => (
        <li key={i}>{inline(l.replace(/^\s*(-|\d+\.)\s/, ""))}</li>
      ))}
    </Tag>
  );
}

function inline(text: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<Link key={k++} href={m[2]}>{m[1]}</Link>);
    else out.push(<strong key={k++}>{m[3]}</strong>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}
