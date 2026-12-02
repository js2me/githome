import { Buffer } from "node:buffer";
import type { ForgeConnection } from "../../../src/shared/api/forge/connection";

const maximumBytes = 20 * 1024;
const maximumMessage = 24_000;
const redacted = "[redacted]";
const secretFields = new Set([
  "accesstoken", "apppassword", "authorization", "clientsecret", "deploytoken", "idtoken", "impersonationtoken",
  "jobtoken", "oauthtoken", "password", "privatekey", "privatetoken", "refreshtoken", "registrationtoken",
  "runnerstoken", "secret", "sshprivatekey", "token", "webhooksecret",
]);

export function createSecretRedactor(connection: ForgeConnection) {
  const token = connection.gitToken.trim();
  const secrets = new Set([token, encodeURIComponent(token), JSON.stringify(token).slice(1, -1)]);
  if (connection.provider === "bitbucket") {
    const credentials = `${connection.email.trim()}:${token}`;
    secrets.add(credentials);
    secrets.add(Buffer.from(credentials, "utf8").toString("base64"));
  }
  const sortedSecrets = [...secrets].filter(Boolean).sort((a, b) => b.length - a.length);
  return (text: string) => sortedSecrets.reduce((result, secret) => result.replaceAll(secret, redacted), text)
    .replace(/(https?:\/\/)[^\s/?#"<>]+:[^\s/?#"<>]*@/gi, `$1${redacted}@`);
}

function sanitizeJson(value: unknown, redact: (text: string) => string, depth = 0): unknown {
  if (depth > 24) return "[nested data omitted]";
  if (typeof value === "string") return redact(value);
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeJson(item, redact, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    redact(key),
    secretFields.has(key.toLowerCase().replace(/[^a-z\d]/g, ""))
      ? redacted
      : sanitizeJson(item, redact, depth + 1),
  ]));
}

async function readLimitedBody(response: Response, signal: AbortSignal) {
  signal.throwIfAborted();
  const reader = response.body?.getReader();
  if (!reader) return { text: "", truncated: false };
  const bytes = new Uint8Array(maximumBytes);
  let length = 0;
  let truncated = false;
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", abort, { once: true });
  try {
    while (true) {
      const chunk = await reader.read();
      signal.throwIfAborted();
      if (chunk.done) break;
      const retained = chunk.value.subarray(0, bytes.length - length);
      bytes.set(retained, length);
      length += retained.length;
      if (retained.length !== chunk.value.length) {
        truncated = true;
        break;
      }
    }
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length), { stream: truncated });
      return { text: /\0/.test(text) ? undefined : text, truncated };
    } catch {
      return { text: undefined, truncated };
    }
  } finally {
    signal.removeEventListener("abort", abort);
    void reader.cancel().catch(() => {});
  }
}

export async function summarizeResponse(
  response: Response,
  redact: (text: string) => string,
  signal: AbortSignal,
  nextPath?: string,
) {
  if (response.status >= 300 && response.status < 400 && response.status !== 304) {
    void response.body?.cancel().catch(() => {});
    return { success: false, message: JSON.stringify({ status: response.status, error: "Provider redirects are not followed." }) };
  }
  const status = response.status;
  const success = response.ok || status === 304;
  const headers = Object.fromEntries(["etag", "retry-after", "x-next-page"].flatMap((key) => {
    const value = response.headers.get(key);
    return value && value.length <= 256 ? [[key, redact(value)]] : [];
  }));
  const metadata = { status, ...(Object.keys(headers).length && { headers }), ...(nextPath && { nextPath: redact(nextPath) }) };
  const mime = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  const { text, truncated } = await readLimitedBody(response, signal);
  const omitted = (reason: string) => ({ success, message: JSON.stringify({ ...metadata, bodyOmitted: reason }) });
  if (text === undefined) return omitted("Binary response. Use the local Agent API for downloads.");
  if (truncated) return omitted("Response is too large. Request a smaller page or a more specific endpoint.");
  let body: unknown = redact(text);
  if (text && (mime === "application/json" || mime?.endsWith("+json") || /^\s*[\[{]/.test(text))) {
    try {
      body = sanitizeJson(JSON.parse(text), redact);
    } catch {
      if (mime === "application/json" || mime?.endsWith("+json")) return omitted("The provider returned invalid JSON.");
    }
  }
  const message = JSON.stringify({ ...metadata, ...(text && { body }) });
  if (message.length > maximumMessage) return omitted("Response is too large. Request a smaller page or a more specific endpoint.");
  return { success, message };
}
