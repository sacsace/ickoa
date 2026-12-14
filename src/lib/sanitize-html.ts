import { inlineClipboardStyles, sanitizeTableStyle } from "@/lib/table-styles";

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "strike",
  "ul",
  "ol",
  "li",
  "blockquote",
  "h2",
  "h3",
  "a",
  "div",
  "span",
  "img",
  "figure",
  "figcaption",
  "table",
  "caption",
  "colgroup",
  "col",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
]);

const ALLOWED_ATTRS = new Set([
  "href",
  "target",
  "rel",
  "class",
  "src",
  "alt",
  "width",
  "height",
  "loading",
  "style",
]);

function isSafeSrc(value: string) {
  const src = value.trim();
  if (!src) return false;
  if (/^javascript:/i.test(src)) return false;
  if (/^(https?:|\/|data:image\/)/i.test(src)) return true;
  return false;
}

const allowedStyles: Record<string, RegExp> = {
  width: /^(?:\d+(?:\.\d+)?(?:%|px)|auto)$/,
  "max-width": /^(?:\d+(?:\.\d+)?(?:%|px)|auto)$/,
  height: /^(?:\d+(?:\.\d+)?(?:%|px)|auto)$/,
  "text-align": /^(?:left|right|center|justify|start|end)$/,
  "font-size": /^(?:(?:x{1,2}-)?small|medium|(?:x{1,3}-)?large|[1-4]\dpx|(?:[6-9]|[1-4]\d)(?:\.\d+)?pt)$/,
  "font-weight": /^(?:normal|bold|[1-9]00)$/,
  "font-style": /^(?:normal|italic)$/,
  "text-decoration": /^(?:underline|line-through|none)$/,
  "margin-left": /^(?:auto|0|\d{1,3}px)$/,
  "margin-right": /^(?:auto|0|\d{1,3}px)$/,
};
const colorValue = /^(?:#[a-f\d]{3}|#[a-f\d]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|transparent)$/;

/** Keep the editor's formatting without accepting arbitrary CSS declarations. */
export function sanitizeInlineStyle(value: string) {
  const allowed: string[] = [];
  for (const part of value.split(";")) {
    const [rawProp, ...rest] = part.split(":");
    if (!rawProp || rest.length === 0) continue;
    const prop = rawProp.trim().toLowerCase();
    const val = rest.join(":").trim().toLowerCase();
    if (prop === "color" || prop === "background-color") {
      if (colorValue.test(val)) allowed.push(`${prop}: ${val}`);
    } else if (prop === "margin" && /^(?:0(?:px)? ){3}40px$/.test(val)) {
      allowed.push("margin-left: 40px");
    } else if (Object.hasOwn(allowedStyles, prop) && allowedStyles[prop].test(val)) {
      allowed.push(`${prop}: ${val}`);
    }
  }
  return allowed.join("; ");
}

/** 게시글 HTML 저장/표시용 간단 새니타이즈 */
export function sanitizePostHtml(html: string, options?: { fromClipboard?: boolean }) {
  if (!html) return "";
  if (typeof window === "undefined") {
    return html
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
      .replace(/<\/?(?:iframe|object|embed|form|input|button|style)[^>]*>/gi, "")
      .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, "")
      .replace(/\s(href|src)\s*=\s*(['"])\s*javascript:[^'"]*\2/gi, "");
  }

  const template = document.createElement("template");
  template.innerHTML = html;
  if (options?.fromClipboard) inlineClipboardStyles(template.content);

  const walk = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        let el = child as HTMLElement;
        let tag = el.tagName.toLowerCase();
        // Some browsers return legacy font/align markup from the editing commands.
        if (tag === "font") {
          const span = document.createElement("span");
          const size = Number(el.getAttribute("size"));
          span.style.fontSize = ["", "x-small", "small", "medium", "large", "x-large", "xx-large", "xxx-large"][size] ?? "";
          span.style.color = el.getAttribute("color") || "";
          span.append(...Array.from(el.childNodes));
          el.replaceWith(span);
          el = span;
          tag = "span";
        }
        // Office clipboard fragments may include metadata, scripts and style sheets.
        if (["style", "script", "title", "xml", "noscript", "template"].includes(tag)) {
          el.remove();
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          walk(el);
          el.replaceWith(...Array.from(el.childNodes));
          continue;
        }
        const align = el.getAttribute("align");
        if (align && allowedStyles["text-align"].test(align)) el.style.textAlign = align;
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if ((tag === "th" || tag === "td") && (name === "colspan" || name === "rowspan")
            && /^[1-9]\d{0,2}$/.test(attr.value)) continue;
          if ((tag === "col" || tag === "colgroup") && name === "span" && /^[1-9]\d{0,2}$/.test(attr.value)) continue;
          if (tag === "th" && name === "scope" && /^(col|row|rowgroup|colgroup)$/.test(attr.value)) continue;
          if (!ALLOWED_ATTRS.has(name)) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "href") {
            const href = attr.value.trim();
            if (/^javascript:/i.test(href)) {
              el.removeAttribute("href");
            } else {
              el.setAttribute("rel", "noopener noreferrer");
              if (href.startsWith("http")) el.setAttribute("target", "_blank");
            }
          }
          if (name === "src") {
            if (!isSafeSrc(attr.value)) {
              el.removeAttribute("src");
            }
          }
          if (name === "style") {
            const cleaned = el.closest("table") && tag !== "img"
              ? sanitizeTableStyle(el.style)
              : sanitizeInlineStyle(attr.value);
            if (cleaned) el.setAttribute("style", cleaned);
            else el.removeAttribute("style");
          }
        }
        if (tag === "img" && !el.getAttribute("src")) {
          el.remove();
          continue;
        }
        if (tag === "img" && !el.getAttribute("loading")) {
          el.setAttribute("loading", "lazy");
        }
        if (tag === "img") {
          const cls = (el.getAttribute("class") || "")
            .split(/\s+/)
            .filter((c) => c && c !== "is-selected" && !c.startsWith("ProseMirror"));
          if (cls.length) el.setAttribute("class", cls.join(" "));
          else el.removeAttribute("class");
        }
        walk(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.parentNode?.removeChild(child);
      }
    }
  };

  walk(template.content);
  return template.innerHTML;
}

export function isHtmlContent(content: string) {
  return /<\/?[a-z][\s\S]*>/i.test(content);
}

export function plainTextFromHtml(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/t[dh]>\s*(?=<t[dh]\b)/gi, "\t")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

/** 본문 HTML에서 첫 이미지 src (썸네일 후보) */
export function firstImageSrcFromHtml(html?: string | null) {
  if (!html) return null;
  const match = html.match(/<img[^>]+src\s*=\s*(["'])(.*?)\1/i);
  const src = match?.[2]?.trim();
  if (!src || !isSafeSrc(src)) return null;
  return src;
}

export function eventCoverImage(event: {
  image?: string | null;
  description?: string | null;
}) {
  const direct = event.image?.trim();
  if (direct) return direct;
  return firstImageSrcFromHtml(event.description);
}

/** 첨부 썸네일이 없으면 본문 첫 이미지를 카드 썸네일로 사용 */
export function newsCoverImage(news: {
  image?: string | null;
  content?: string | null;
}) {
  const direct = news.image?.trim();
  if (direct) return direct;
  return firstImageSrcFromHtml(news.content);
}
