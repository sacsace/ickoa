/** Only ordinary web links are accepted as sources, including on manual entry. */
export function newsSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (raw.length > 4096 || !/^https?:\/\//i.test(raw) || /[\s\\]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname;
    if (url.username || url.password || url.port || url.href.length > 4096 ||
        !host.includes(".") || !/^[a-z0-9.-]+$/.test(host) || /^[\d.]+$/.test(host) ||
        host.endsWith(".") || /\.(local|localhost|internal|home\.arpa)$/.test(host)) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export const invalidNewsSource = "http:// 또는 https://로 시작하는 공개 기사 링크를 입력해 주세요.";

export function parseNewsSource(value: unknown) {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const source = newsSourceUrl(value);
  if (!source) throw new Error(invalidNewsSource);
  return source;
}
