// Requests to model providers (FR-AI-001/002, AT-AI1-6). Each dialect builds its URL, headers and body as the
// provider documents them, and reads the text of the answer. Only the base URL the user set is ever called.
import type { Dialect } from "./config";

/** `image` = a picture of the view as a data URL (JPEG or PNG), sent with that message only (FR-AI-005).
 *  `images` = pictures the user dropped on faces (FR-AI-7.14, AIV7), sent after the view picture, in mark order. */
export interface ChatMessage { role: "user" | "assistant"; content: string; image?: string; images?: string[] }
export interface ChatInput { system: string; messages: ChatMessage[]; model: string }
export interface Target { dialect: Dialect; base: string; key: string }
export interface HttpRequest { url: string; init: { method: string; headers: Record<string, string>; body?: string } }
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** An error from the provider, in words a person can act on (English; the panel translates the known ones). */
export class ProviderError extends Error {
  constructor(msg: string, readonly status = 0, readonly params: Record<string, string | number> = {}) { super(msg); this.name = "ProviderError"; }
}

const MAX_TOKENS = 8192;

/** A data URL's media type and base64 data. */
export function dataUrl(u: string): { mime: string; data: string } {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(u);
  return m ? { mime: m[1], data: m[2] } : { mime: "image/jpeg", data: "" };
}

/** Every picture of a message: the view first, then the dropped ones. */
export const picturesOf = (m: ChatMessage): string[] => [...(m.image ? [m.image] : []), ...(m.images ?? [])];

const openaiMsg = (m: ChatMessage) => {
  const ps = picturesOf(m);
  return ps.length
    ? { role: m.role, content: [{ type: "text", text: m.content }, ...ps.map(url => ({ type: "image_url", image_url: { url } }))] }
    : { role: m.role, content: m.content };
};
const anthropicMsg = (m: ChatMessage) => {
  const ps = picturesOf(m);
  if (!ps.length) return { role: m.role, content: m.content };
  return {
    role: m.role, content: [
      ...ps.map(u => { const d = dataUrl(u); return { type: "image", source: { type: "base64", media_type: d.mime, data: d.data } }; }),
      { type: "text", text: m.content },
    ],
  };
};
const geminiMsg = (m: ChatMessage) => {
  const parts: unknown[] = picturesOf(m).map(u => { const d = dataUrl(u); return { inline_data: { mime_type: d.mime, data: d.data } }; });
  parts.push({ text: m.content });
  return { role: m.role === "assistant" ? "model" : "user", parts };
};

export function chatRequest(t: Target, c: ChatInput): HttpRequest {
  const base = t.base.replace(/\/+$/, "");
  const json = { "Content-Type": "application/json" };
  if (t.dialect === "anthropic") {
    return {
      url: `${base}/messages`,
      init: {
        method: "POST",
        headers: { ...json, "x-api-key": t.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: c.model, max_tokens: MAX_TOKENS, system: c.system, messages: c.messages.map(anthropicMsg) }),
      },
    };
  }
  if (t.dialect === "gemini") {
    return {
      url: `${base}/models/${encodeURIComponent(c.model.replace(/^models\//, ""))}:generateContent`,
      init: {
        method: "POST",
        headers: { ...json, "x-goog-api-key": t.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: c.system }] },
          contents: c.messages.map(geminiMsg),
        }),
      },
    };
  }
  return {
    url: `${base}/chat/completions`,
    init: {
      method: "POST",
      headers: { ...json, ...(t.key ? { Authorization: `Bearer ${t.key}` } : {}) },
      body: JSON.stringify({ model: c.model, messages: [{ role: "system", content: c.system }, ...c.messages.map(openaiMsg)] }),
    },
  };
}

export function modelsRequest(t: Target): HttpRequest {
  const base = t.base.replace(/\/+$/, "");
  const headers: Record<string, string> =
    t.dialect === "anthropic" ? { "x-api-key": t.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }
      : t.dialect === "gemini" ? { "x-goog-api-key": t.key }
        : t.key ? { Authorization: `Bearer ${t.key}` } : {};
  return { url: `${base}/models`, init: { method: "GET", headers } };
}

/** The text of an answer. */
export function chatText(dialect: Dialect, d: unknown): string {
  const o = d as Record<string, any>;
  let s: unknown;
  if (dialect === "anthropic") s = Array.isArray(o?.content) ? o.content.filter((p: any) => p?.type === "text").map((p: any) => p.text).join("") : undefined;
  else if (dialect === "gemini") s = o?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? "").join("");
  else { const c = o?.choices?.[0]?.message?.content; s = Array.isArray(c) ? c.map((p: any) => p?.text ?? "").join("") : c; }
  if (typeof s !== "string" || !s.trim()) throw new ProviderError("The provider sent an empty answer");
  return s;
}

/** Model ids of a model list. */
export function modelIds(dialect: Dialect, d: unknown): string[] {
  const o = d as Record<string, any>;
  const list: string[] = dialect === "gemini"
    ? (o?.models ?? []).filter((m: any) => !m?.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent")).map((m: any) => String(m?.name ?? "").replace(/^models\//, ""))
    : (o?.data ?? []).map((m: any) => String(m?.id ?? ""));
  return [...new Set(list.filter(Boolean))].sort();
}

/** The provider's own message from an error answer. */
function statusError(status: number, body: string): ProviderError {
  let msg = "";
  try { const d = JSON.parse(body); msg = d?.error?.message ?? d?.message ?? (typeof d?.error === "string" ? d.error : ""); } catch { msg = body.slice(0, 300); }
  const what = status === 401 || status === 403 ? "The provider refused the key" : status === 404 ? "The provider does not know this address or model" : status === 429 ? "The provider says too many requests or no credit left" : "The provider answered {status}";
  // The provider's own words stay as they came; the sentence around them is translated (ProviderError.params).
  return new ProviderError(msg ? what + ": {msg}" : what, status, { status, msg: String(msg).slice(0, 300) });
}

async function send(r: HttpRequest, fetchFn: Fetch, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try { res = await fetchFn(r.url, { ...r.init, signal }); }
  catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ProviderError("No answer from the provider: check the address, the network, and that it allows requests from this page");
  }
  const text = await res.text();
  if (!res.ok) throw statusError(res.status, text);
  try { return JSON.parse(text); } catch { throw new ProviderError("The provider's answer is not JSON"); }
}

/** Hiccups seen on OpenRouter: an empty answer, or a cut-off one that is not JSON. Each is asked for once more. */
const AGAIN = ["The provider sent an empty answer", "The provider's answer is not JSON"];

/** One answer; a hiccup (AGAIN) is asked for once more. */
export async function chat(t: Target, c: ChatInput, fetchFn: Fetch = fetch.bind(globalThis), signal?: AbortSignal): Promise<string> {
  try { return chatText(t.dialect, await send(chatRequest(t, c), fetchFn, signal)); }
  catch (e) {
    if (!(e instanceof ProviderError) || !AGAIN.includes(e.message) || signal?.aborted) throw e;
    return chatText(t.dialect, await send(chatRequest(t, c), fetchFn, signal));
  }
}

export async function listModels(t: Target, fetchFn: Fetch = fetch.bind(globalThis), signal?: AbortSignal): Promise<string[]> {
  return modelIds(t.dialect, await send(modelsRequest(t), fetchFn, signal));
}
