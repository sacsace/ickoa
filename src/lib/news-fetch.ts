import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import ipaddr from "ipaddr.js";
import { newsSourceUrl } from "./news-source";

const unzip = promisify(gunzip);

// Validate the addresses used by the socket itself. A separate DNS check followed
// by fetch() would let the host resolve to a different address on the second lookup.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    if (!addresses.length || addresses.some(({ address, family }) =>
      ipaddr.parse(address).range() !== "unicast" || (family === 6 && !/^[23][a-f\d]{3}:/i.test(address))
    )) return callback(new Error("Non-public news address"), []);
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export async function fetchNewsResource(source: string, kind: "article" | "image") {
  const isArticle = kind === "article";
  const limit = (isArticle ? 2 : 5) * 1024 * 1024;
  const signal = AbortSignal.timeout(isArticle ? 8000 : 5000);
  for (let hop = 0; hop <= 4; hop++) {
    const url = newsSourceUrl(source);
    if (!url) throw new Error("Invalid news URL");
    const client = url.startsWith("https:") ? https : http;
    const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
      client.get(url, {
        signal,
        agent: false,
        lookup: publicLookup,
        headers: {
          "User-Agent": "ICKOA/1.0 (News link preview)",
          "Accept": isArticle ? "text/html,application/xhtml+xml" : "image/jpeg,image/png,image/webp,image/gif,image/avif",
          "Accept-Encoding": "gzip, identity",
        },
      }, resolve).on("error", reject);
    });
    try {
      const { statusCode, headers } = response;
      if (headers.location && [301, 302, 303, 307, 308].includes(statusCode ?? 0)) {
        source = new URL(headers.location, url).href;
        continue;
      }
      const type = headers["content-type"] ?? "";
      const mime = type.split(";")[0].trim().toLowerCase();
      const allowed = isArticle ? ["text/html", "application/xhtml+xml"]
        : ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
      if (statusCode !== 200 || !allowed.includes(mime) || Number(headers["content-length"]) > limit) {
        throw new Error("Invalid news response");
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of response) {
        size += chunk.length;
        if (size > limit) throw new Error("News resource too large");
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      const encoding = headers["content-encoding"];
      if (encoding === "gzip") return { url, type, bytes: await unzip(body, { maxOutputLength: limit }) };
      if (encoding && encoding !== "identity") throw new Error("Unsupported encoding");
      return { url, type, bytes: body };
    } finally {
      response.destroy();
    }
  }
  throw new Error("Too many news redirects");
}
