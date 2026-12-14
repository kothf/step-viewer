// Ask the Assistant for a vault search (FRS-ai FR-AI-092): one model call with the vault's names only, its JSON
// answer checked into chips. Loaded on first use, so the vault does not pull the Assistant into its bundle.

import { t } from "../i18n";
import { loadConfig, notReady, settingsOf, providerInfo, type ProviderId } from "./config";
import { getKey } from "./keys";
import { chat, ProviderError } from "./providers";
import { chipsFromJson, vaultPrompt, type QueryChip, type VaultContext } from "./vaultQuery";

/** Whether a provider is set up, so the Ask button may show. */
export const assistantReady = () => !notReady(loadConfig());

/** The sentence read by the model; throws with a shown message when it cannot answer. */
export async function askVault(sentence: string, ctx: VaultContext, signal?: AbortSignal): Promise<{ chips: QueryChip[]; dropped: string[] }> {
  const c = loadConfig(), why = notReady(c);
  if (why) throw new Error(t(why));
  const id = c.provider as ProviderId, s = settingsOf(c, id), info = providerInfo(id);
  const key = info.needsKey ? await getKey(id) : "";
  try {
    const text = await chat({ dialect: info.dialect, base: s.base, key }, { system: vaultPrompt(ctx), messages: [{ role: "user", content: sentence }], model: (s.fast || s.reasoning)! }, fetch.bind(window), signal);
    return chipsFromJson(text, ctx);
  } catch (e) {
    if (e instanceof ProviderError) throw new Error(t(e.message, e.params));
    throw e;
  }
}
