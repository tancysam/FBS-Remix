/**
 * FBS keeps its announcements as HTML, and its own page turns them into markup (`$(el).html($(el).text())`). Here the
 * HTML is never put into the page as markup: it is parsed in an inert document and rebuilt as a small tree of
 * paragraphs, line breaks, lists, emphasis and web links. Everything else keeps only its text, and scripts, styles,
 * images and embeds are dropped whole. `features/announcements/RichText.tsx` draws the tree with React.
 */

export type RichTag = "block" | "br" | "ul" | "ol" | "li" | "strong" | "em" | "u" | "a";
export type RichNode = string | { tag: RichTag; href?: string; children: RichNode[] };

/** Links in an announcement are read as if they sat on the FBS page. */
const LINK_BASE = "https://fbsm.intranet.smu.edu.sg/FBSMobile_UI/";

const DROPPED = new Set([
  "script", "style", "template", "noscript", "iframe", "frame", "frameset", "object", "embed", "img", "picture", "video",
  "audio", "source", "track", "canvas", "svg", "math", "head", "title", "meta", "link", "base", "form", "input", "button",
  "select", "textarea",
]);
const BLOCKS = new Set(["p", "div", "section", "article", "header", "footer", "blockquote", "pre", "tr", "dl", "dt", "dd", "center", "address"]);
const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const INLINE: Record<string, RichTag> = { b: "strong", strong: "strong", i: "em", em: "em", u: "u", ins: "u", ul: "ul", ol: "ol", li: "li" };

function safeHref(raw: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw.trim(), LINK_BASE);
    return url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const isEmpty = (nodes: RichNode[]): boolean => nodes.every((n) => (typeof n === "string" ? n.trim() === "" : n.tag !== "br" && isEmpty(n.children)));

function walk(node: Node): RichNode[] {
  if (node.nodeType === 3) return node.textContent ? [node.textContent] : [];
  if (node.nodeType !== 1) return [];
  const el = node as Element;
  const name = el.tagName.toLowerCase();
  if (DROPPED.has(name)) return [];
  if (name === "br") return [{ tag: "br", children: [] }];
  const children = [...el.childNodes].flatMap(walk);
  if (name === "hr") return [{ tag: "block", children: [] }];
  if (name === "td" || name === "th") return [...children, " "];
  if (isEmpty(children)) return [];
  if (HEADINGS.has(name)) return [{ tag: "block", children: [{ tag: "strong", children }] }];
  if (BLOCKS.has(name)) return [{ tag: "block", children }];
  if (name === "a") {
    const href = safeHref(el.getAttribute("href"));
    return href ? [{ tag: "a", href, children }] : children;
  }
  const tag = INLINE[name];
  return tag ? [{ tag, children }] : children;
}

/** Turns FBS's HTML into a tree that holds nothing but text and the tags above. */
export function parseRichText(html: string): RichNode[] {
  const parse = (source: string) => new DOMParser().parseFromString(source, "text/html").body;
  let body = parse(html);
  // Stored escaped (`&lt;p&gt;`), the HTML arrives as text that looks like tags: read it once more.
  if (body.children.length === 0 && /<\/?[a-z][^>]*>/i.test(body.textContent ?? "")) body = parse(body.textContent ?? "");
  const nodes = [...body.childNodes].flatMap(walk);
  return isEmpty(nodes) ? [] : nodes;
}

/** The text of a tree on one line, for a preview. */
export function richPlainText(nodes: RichNode[]): string {
  const text = (n: RichNode): string => (typeof n === "string" ? n : n.tag === "br" || n.tag === "block" || n.tag === "li" ? ` ${n.children.map(text).join("")} ` : n.children.map(text).join(""));
  return nodes.map(text).join("").replace(/\s+/g, " ").trim();
}

/** Text compared loosely: letters and digits only, in lower case. */
const loose = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
const nodeText = (n: RichNode): string => (typeof n === "string" ? n : n.children.map(nodeText).join(""));
const isGap = (n: RichNode) => (typeof n === "string" ? n.trim() === "" : n.tag === "br");
const isBreak = (n: RichNode) => typeof n !== "string" && (n.tag === "br" || n.tag === "block" || n.tag === "ul" || n.tag === "ol");
function trimStart(nodes: RichNode[]): RichNode[] {
  let i = 0;
  while (i < nodes.length && isGap(nodes[i]!)) i++;
  return nodes.slice(i);
}

/**
 * FBS's notices usually open with their own title, underlined, as the first line of the text. The app already shows
 * the title, so that first line is left out when it says the same thing (ignoring case, spacing and punctuation).
 */
export function withoutTitle(nodes: RichNode[], title: string): RichNode[] {
  const want = loose(title);
  if (!want) return nodes;
  const strip = (list: RichNode[]): RichNode[] | null => {
    const rest = trimStart(list);
    const first = rest[0];
    if (first === undefined) return null;
    if (typeof first !== "string" && first.tag === "block") {
      if (loose(nodeText(first)) === want) return trimStart(rest.slice(1));
      const inner = strip(first.children);
      if (inner === null) return null;
      return isEmpty(inner) ? trimStart(rest.slice(1)) : [{ ...first, children: inner }, ...rest.slice(1)];
    }
    let end = rest.findIndex(isBreak);
    if (end === -1) end = rest.length;
    return loose(rest.slice(0, end).map(nodeText).join("")) === want ? trimStart(rest.slice(end)) : null;
  };
  return strip(nodes) ?? nodes;
}
