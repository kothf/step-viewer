// Assistant providers and their settings (FR-AI-001). Small and synchronous, so the header button and the
// Settings page can show whether a provider is set up without loading any assistant code (NFR-AI-004).
// Keys are not here: src/ai/keys.ts keeps them encrypted (FR-AI-003); this file only says whether one is stored.

export type ProviderId = "openrouter" | "openai" | "anthropic" | "gemini" | "gateway" | "local";
/** How a provider's requests are shaped. */
export type Dialect = "openai" | "anthropic" | "gemini";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  dialect: Dialect;
  /** Default base URL ("" = the user types it). */
  base: string;
  /** False: a key is optional (local servers). */
  needsKey: boolean;
  /** Suggested models, [fast, reasoning]; "" = none suggested (the model list fills them). */
  models: [string, string];
}

export const PROVIDERS: ProviderInfo[] = [
  { id: "openrouter", label: "OpenRouter", dialect: "openai", base: "https://openrouter.ai/api/v1", needsKey: true, models: ["", ""] },
  { id: "openai", label: "OpenAI", dialect: "openai", base: "https://api.openai.com/v1", needsKey: true, models: ["", ""] },
  { id: "anthropic", label: "Anthropic", dialect: "anthropic", base: "https://api.anthropic.com/v1", needsKey: true, models: ["claude-haiku-5-5", "claude-opus-5-5"] },
  { id: "gemini", label: "Google Gemini", dialect: "gemini", base: "https://generativelanguage.googleapis.com/v1beta", needsKey: true, models: ["gemini-flash-latest", "gemini-pro-latest"] },
  { id: "gateway", label: "OpenAI-compatible gateway (OpenPort, LiteLLM…)", dialect: "openai", base: "", needsKey: false, models: ["", ""] },
  { id: "local", label: "Local server (Ollama, LM Studio)", dialect: "openai", base: "http://localhost:11434/v1", needsKey: false, models: ["", ""] },
];

export const providerInfo = (id: string): ProviderInfo => PROVIDERS.find(p => p.id === id) ?? PROVIDERS[0];

/** What is stored per provider (no key). */
export interface ProviderSettings { base: string; fast: string; reasoning: string }
/** `picture`: a picture of the view goes with requests; false (the default) = the metadata-only lock (FR-AI-005). */
export interface AiConfig { provider: ProviderId | ""; providers: Partial<Record<ProviderId, ProviderSettings>>; picture?: boolean }

export const CONFIG_KEY = "mc:ai";
/** Encrypted keys by provider (written by keys.ts). */
export const KEYS_KEY = "mc:aiKeys";

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export function parseConfig(text: string | null): AiConfig {
  const out: AiConfig = { provider: "", providers: {} };
  if (!text) return out;
  try {
    const d = JSON.parse(text) as Partial<AiConfig>;
    if (d && typeof d === "object") {
      if (PROVIDERS.some(p => p.id === d.provider)) out.provider = d.provider as ProviderId;
      if (d.picture === true) out.picture = true;
      for (const p of PROVIDERS) {
        const s = d.providers?.[p.id];
        if (s && typeof s === "object") out.providers[p.id] = { base: String(s.base ?? ""), fast: String(s.fast ?? ""), reasoning: String(s.reasoning ?? "") };
      }
    }
  } catch { /* a broken entry counts as none */ }
  return out;
}

export const loadConfig = () => parseConfig(read(CONFIG_KEY));

export function saveConfig(c: AiConfig) {
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(c)); } catch { /* private mode */ }
  window.dispatchEvent(new Event("mc-ai-config"));
}

/** A provider's settings with its defaults filled in. */
export function settingsOf(c: AiConfig, id: ProviderId): ProviderSettings {
  const info = providerInfo(id), s = c.providers[id];
  return { base: (s?.base || info.base).replace(/\/+$/, ""), fast: s?.fast || info.models[0], reasoning: s?.reasoning || info.models[1] };
}

/** Whether an encrypted key is stored for the provider. */
export function hasKey(id: ProviderId): boolean {
  try { const d = JSON.parse(read(KEYS_KEY) ?? "{}") as Record<string, unknown>; return !!d[id]; } catch { return false; }
}

/** Why the assistant cannot send yet ("" = ready). Plain English; the caller translates. */
export function notReady(c = loadConfig(), keyed: (id: ProviderId) => boolean = hasKey): string {
  if (!c.provider) return "Choose a provider in Settings ▸ Assistant";
  const info = providerInfo(c.provider), s = settingsOf(c, c.provider);
  if (!s.base) return "Type the provider's address in Settings ▸ Assistant";
  if (info.needsKey && !keyed(c.provider)) return "Add your key in Settings ▸ Assistant";
  if (!s.fast && !s.reasoning) return "Choose a model in Settings ▸ Assistant";
  return "";
}
