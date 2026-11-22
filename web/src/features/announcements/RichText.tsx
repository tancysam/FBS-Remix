import { Fragment, type ReactNode } from "react";
import type { RichNode } from "../../lib/richText";

function draw(node: RichNode, key: number): ReactNode {
  if (typeof node === "string") return node;
  const children = node.children.map(draw);
  switch (node.tag) {
    case "br":
      return <br key={key} />;
    case "block":
      return (
        <div key={key} className="mb-2 min-h-2 last:mb-0">
          {children}
        </div>
      );
    case "ul":
      return (
        <ul key={key} className="mb-2 list-disc pl-5 last:mb-0">
          {children}
        </ul>
      );
    case "ol":
      return (
        <ol key={key} className="mb-2 list-decimal pl-5 last:mb-0">
          {children}
        </ol>
      );
    case "li":
      return <li key={key}>{children}</li>;
    case "strong":
      return <strong key={key} className="font-semibold">{children}</strong>;
    case "em":
      return <em key={key}>{children}</em>;
    case "u":
      return <u key={key}>{children}</u>;
    case "a":
      return (
        <a key={key} href={node.href} target="_blank" rel="noreferrer" className="font-medium break-words text-brand underline underline-offset-2 hover:text-ink active:text-ink">
          {children}
          <span className="sr-only">, opens in a new tab</span>
        </a>
      );
    default:
      return <Fragment key={key}>{children}</Fragment>;
  }
}

/** FBS's HTML, cleaned by `lib/richText.ts` (see `noticeBody`), drawn as plain React elements. */
export function RichText({ nodes }: { nodes: RichNode[] }) {
  return <div className="leading-relaxed break-words text-ink-2">{nodes.map(draw)}</div>;
}
