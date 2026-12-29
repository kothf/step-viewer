// Vault folders used before (FR-PDM-002): a vault on disk opens again from the Vault menu without the folder picker.
import { folderMemory, type KeptFolder } from "../folderMemory";

export { FOLDERS_MAX } from "../folderMemory";
export type VaultFolder = KeptFolder;
const kept = folderMemory("mc-vault-folders");
export const useMemoryFolders = kept.useMemory;
export const vaultFolders = kept.list;
export const rememberFolder = kept.remember;
export const folderHandle = (key: string) => kept.handle(key);
export const forgetFolder = kept.forget;
