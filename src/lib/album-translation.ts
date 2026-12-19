import { resolve } from "node:path";

// Load the native Node module directly so its worker can resolve the WASM runtime.
export async function prepareAlbumTranslator() {
  const { ModelStore, createWorkerEngine, selectModelSet, DEFAULT_RECORDS_URL, DEFAULT_ATTACHMENTS_URL } =
    await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ "@molecule/api-ai-translation-bergamot");
  const store = new ModelStore({
    cacheDir: resolve(process.env.BERGAMOT_CACHE_DIR || "node_modules/.cache/album-bergamot"),
    recordsUrl: DEFAULT_RECORDS_URL,
    attachmentsUrl: DEFAULT_ATTACHMENTS_URL,
    recordsMaxAgeMs: Number.MAX_SAFE_INTEGER,
    fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000) }),
  });
  const model = selectModelSet(await store.records(), "ko", "en");
  if (!model) throw new Error("Korean translation model unavailable");
  const [spec, runtime] = await Promise.all([store.ensureModel(model), store.ensureRuntime()]);
  const engine = createWorkerEngine({ runtime: async () => runtime, workers: 1, maxLoadedRoutes: 1 });
  return { engine, models: [spec] };
}

let translator: ReturnType<typeof prepareAlbumTranslator> | undefined;
let idleTimer: NodeJS.Timeout | undefined;
let active = 0;

async function translateKorean(text: string) {
  clearTimeout(idleTimer);
  active++;
  try {
    translator ??= prepareAlbumTranslator().catch((error) => {
      translator = undefined;
      throw error;
    });
    const { engine, models } = await translator;
    const [english] = await engine.translate({ models, texts: [text], html: false });
    return english.trim();
  } finally {
    // Share a single worker while the editor types, then release its model memory.
    if (--active === 0 && translator) {
      idleTimer = setTimeout(() => {
        void translator?.then(({ engine }) => engine.close()).catch(() => {});
        translator = undefined;
      }, 60_000).unref();
    }
  }
}

// Short titles can lose the year or the host's name during translation.
const organizations = [
  [/^첸나이\s*한인회(?:\s+|$)/, "Korean Association in Chennai"],
  [/^한인회(?:\s+|$)/, "Korean Association"],
  [/^첸나이\s*한글학교(?:\s+|$)/, "Chennai Korean Language School"],
  [/^한글학교(?:\s+|$)/, "Korean Language School"],
] as const;

export async function translateAlbumTitle(title: string, translate = translateKorean) {
  let body = title.trim();
  const prefix: string[] = [];
  const date = /^(\d{4})\s*년도?(?:\s*(1[0-2]|0?[1-9])\s*월(?:\s*(3[01]|[12]\d|0?[1-9])\s*일)?)?\s*/.exec(body);
  if (date) {
    const [, year, month, day] = date;
    const monthName = month && new Date(2000, Number(month) - 1).toLocaleString("en", { month: "long" });
    prefix.push([monthName, day && `${Number(day)},`, year].filter(Boolean).join(" "));
    body = body.slice(date[0].length);
  }
  for (const [pattern, name] of organizations) {
    if (!pattern.test(body)) continue;
    prefix.push(name);
    body = body.replace(pattern, "");
    break;
  }
  let english = body;
  if (/[가-힣]/.test(body)) {
    const normalized = body.replace(/졸업식?\s*(?:과|및|·|&)\s*입학식?/g, "졸업식 및 입학식");
    english = (await translate(normalized))
      .replace(/Graduation(?: Ceremony)? and Entrance Ceremony/gi, "Graduation and Entrance Ceremonies");
    if (!english || /[가-힣]/.test(english)) throw new Error("Incomplete title translation");
  }
  return [...prefix, english].filter(Boolean).join(" ");
}
