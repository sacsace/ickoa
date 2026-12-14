// Word and Excel store cell formatting in both inline styles and class rules.
// Read the rules in a detached stylesheet. Never add clipboard CSS to the page.
export function inlineClipboardStyles(fragment: DocumentFragment) {
  const rules = new Map<string, string>();
  if (typeof CSSStyleSheet !== "undefined" && "replaceSync" in CSSStyleSheet.prototype) {
    for (const block of fragment.querySelectorAll("style")) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync((block.textContent ?? "").replace(/<!--|-->/g, ""));
      for (const rule of sheet.cssRules) {
        if (!(rule instanceof CSSStyleRule)) continue;
        for (const selector of rule.selectorText.split(",")) {
          const key = selector.trim();
          if (!/^(?:[a-z]+)?(?:\.[\w-]+)?$/i.test(key)) continue;
          rules.set(key, (rules.get(key) ?? "") + rule.style.cssText);
        }
      }
    }
  }

  for (const el of fragment.querySelectorAll<HTMLElement>("table, table *, [class]")) {
    if (!el.style) continue;
    const tag = el.localName;
    const classes = Array.from(el.classList);
    const inherited = [tag, ...classes.map((c) => "." + c), ...classes.map((c) => tag + "." + c)]
      .map((key) => rules.get(key)).join("");
    let defaults = "";
    if (tag === "td" || tag === "th") {
      const table = el.closest("table");
      const border = table?.getAttribute("border");
      const padding = table?.getAttribute("cellpadding");
      if (padding && /^\d{1,2}$/.test(padding)) defaults += `padding:${padding}px;`;
      if (border && /^\d{1,2}$/.test(border)) {
        defaults += border === "0" ? "border:none;" : "border:1px solid currentcolor;";
      }
    }
    if (defaults || inherited) el.style.cssText = defaults + inherited + el.style.cssText;
    if (tag === "table" && classes.includes("editor-table")) el.className = "editor-table";
    else el.removeAttribute("class");
    if (!el.style.backgroundColor) el.style.backgroundColor = el.getAttribute("bgcolor") ?? "";
    if (!el.style.verticalAlign) el.style.verticalAlign = el.getAttribute("valign") ?? "";
    if (tag === "table") {
      const align = el.getAttribute("align")?.toLowerCase();
      if (align === "left" || align === "right" || align === "center") {
        el.style.marginLeft = align === "left" ? "0" : "auto";
        el.style.marginRight = align === "right" ? "0" : "auto";
      }
      el.removeAttribute("align");
    }
  }
}

const lengthValue = /^(?:0|\d{1,4}(?:\.\d+)?(?:px|pt|cm|mm|in|pc|%))$/i;
const colorValue = /^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d.,%\s]+\))$/i;
const tableProperties: Record<string, RegExp> = {
  width: lengthValue,
  height: lengthValue,
  "min-width": lengthValue,
  "max-width": lengthValue,
  "border-collapse": /^(collapse|separate)$/,
  "border-spacing": /^(?:\d{1,2}px)(?: \d{1,2}px)?$/,
  "table-layout": /^(auto|fixed)$/,
  "text-align": /^(left|right|center|justify|start|end)$/,
  "vertical-align": /^(baseline|middle|top|bottom)$/,
  "white-space": /^(normal|nowrap|pre-wrap|pre-line)$/,
  "font-family": /^[\p{L}\p{M}\d\s"',-]{1,200}$/u,
  "font-size": /^(?:\d{1,2}(?:\.\d+)?(?:px|pt)|(?:x{1,2}-)?small|medium|(?:x{1,3}-)?large)$/,
  "font-weight": /^(normal|bold|[1-9]00)$/,
  "font-style": /^(normal|italic)$/,
  "text-decoration-line": /^(none|underline|line-through)$/,
  "line-height": /^(?:normal|\d{1,3}(?:\.\d+)?(?:px|pt|%)?)$/,
  "background-color": colorValue,
  color: colorValue,
  "margin-left": /^(auto|0px|\d{1,3}(?:\.\d+)?(?:px|pt))$/,
  "margin-right": /^(auto|0px|\d{1,3}(?:\.\d+)?(?:px|pt))$/,
};
for (const side of ["top", "right", "bottom", "left"]) {
  tableProperties[`padding-${side}`] = lengthValue;
  tableProperties[`border-${side}-color`] = colorValue;
  tableProperties[`border-${side}-width`] = lengthValue;
  tableProperties[`border-${side}-style`] = /^(none|solid|dotted|dashed|double)$/;
}

const declarations = Object.entries(tableProperties);

/** The browser expands shorthand such as background and border into individual properties. */
export function sanitizeTableStyle(style: CSSStyleDeclaration) {
  const clean = document.createElement("span").style;
  for (const [property, allowed] of declarations) {
    const value = style.getPropertyValue(property);
    if (value && allowed.test(value)) clean.setProperty(property, value);
  }
  return clean.cssText;
}
