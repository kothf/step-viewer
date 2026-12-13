// What a macro reads of the open vault (SC12c, FR-SC-180..182). The page answers the sandbox's `vault` requests
// here: plain objects only, so they cross to the worker as they are.
import type { FileRec, SearchQuery, TreeNode, Vault } from "../pdm/vault";

/** A vault file as a macro sees it (FR-SC-180). */
export interface VaultFileInfo {
  id: string; path: string; name: string; folder: string; kind: string;
  version: number; revision: string | null; state: string;
  checkedOutBy: string | null; mine: boolean;
  date: string; user: string; comment: string;
  card: Record<string, string>;
}
/** One version in a file's history. */
export interface VaultVersion { version: number; revision: string | null; state: string; date: string; user: string; comment: string }
/** A reference tree (where used, contains). */
export interface VaultTree { path: string; version: number; qty: number; children: VaultTree[] }

/** What the run message tells a macro about the vault, before it asks anything. */
export interface VaultIntro {
  name: string; user: string;
  /** The vault file of the document on screen, or null. */
  current: VaultFileInfo | null;
  /** Whether the document on screen shows the vault's latest version (check out over an older one is refused). */
  latestShown: boolean;
  /** Whether a check-in needs a comment. */
  commentRequired: boolean;
  /** Whether the file's state can be checked out. */
  canCheckOut: boolean;
}

/** Search keys a macro may give, and the kinds the vault knows. */
export const SEARCH_KEYS = ["text", "state", "kind", "revision", "checkedOutBy", "folder", "from", "to", "fields", "content"] as const;
export const VAULT_KINDS = ["part", "assembly", "drawing", "STEP", "PDF", "DXF", "image", "spreadsheet", "file"] as const;

/** What a run asks the page (the sandbox sends the op and its plain arguments). */
export type VaultOp =
  | { op: "search"; q: VaultSearch }
  | { op: "files"; folder: string }
  | { op: "file"; ref: string }
  | { op: "history"; ref: string }
  | { op: "whereUsed"; ref: string }
  | { op: "contains"; ref: string };
export type VaultSearch = Partial<Record<Exclude<(typeof SEARCH_KEYS)[number], "fields">, string>> & { fields?: Record<string, string> };

/** An error the macro sees as it is. */
export class VaultQueryError extends Error { constructor(msg: string) { super(msg); this.name = "VaultQueryError"; } }

const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

export function fileInfo(v: Vault, f: FileRec): VaultFileInfo {
  const lv = v.latest(f);
  return {
    id: f.id, path: f.path, name: base(f.path), folder: dirOf(f.path), kind: f.kind,
    version: lv.n, revision: f.revision ?? null, state: f.state,
    checkedOutBy: f.checkout?.user ?? null, mine: !!f.checkout && f.checkout.user === v.user && f.checkout.computer === v.computer,
    date: lv.at, user: lv.user, comment: lv.comment, card: { ...(f.card ?? {}) },
  };
}

/** Edits between two texts (for "did you mean"). */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** The file a reference names: an id, a path, or a file name only one file has (FR-SC-182). */
export function findFile(files: FileRec[], ref: string): FileRec {
  if (typeof ref !== "string" || !ref.trim()) throw new VaultQueryError("Name a vault file by its path, name or id");
  const r = ref.trim().replace(/^\/+/, ""), low = r.toLowerCase();
  const byId = files.find(f => f.id === r);
  if (byId) return byId;
  const byPath = files.find(f => f.path.toLowerCase() === low);
  if (byPath) return byPath;
  const byName = files.filter(f => base(f.path).toLowerCase() === low);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) throw new VaultQueryError(`${byName.length} files are named "${r}": ${byName.map(f => f.path).join(", ")}. Give the path`);
  const near = files.map(f => ({ p: f.path, d: Math.min(distance(base(f.path).toLowerCase(), low), distance(f.path.toLowerCase(), low)) }))
    .filter(x => x.d <= Math.max(2, Math.floor(low.length / 3))).sort((a, b) => a.d - b.d).slice(0, 3);
  throw new VaultQueryError(`No vault file "${r}"${near.length ? `; did you mean ${near.map(x => `"${x.p}"`).join(", ")}?` : ""}`);
}

const treeOf = (n: TreeNode): VaultTree => ({ path: n.path, version: n.version, qty: n.qty, children: n.children.map(treeOf) });

/** Checks a search a macro gave and turns it into the vault's own query. */
export function searchQuery(q: unknown): { query: SearchQuery; folder: string } {
  if (typeof q === "string") return { query: { text: q }, folder: "" };
  if (!q || typeof q !== "object" || Array.isArray(q)) throw new VaultQueryError("vault.search(): give a text or an object of search keys");
  const o = q as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!(SEARCH_KEYS as readonly string[]).includes(k)) throw new VaultQueryError(`vault.search(): unknown key "${k}"; known keys: ${SEARCH_KEYS.join(", ")}`);
  const query: SearchQuery = {};
  for (const k of ["text", "state", "kind", "revision", "checkedOutBy", "from", "to", "content"] as const) {
    const x = o[k];
    if (x == null) continue;
    if (typeof x !== "string") throw new VaultQueryError(`vault.search(): ${k} must be a text`);
    query[k] = x;
  }
  if (query.kind && !(VAULT_KINDS as readonly string[]).includes(query.kind)) throw new VaultQueryError(`vault.search(): kind "${query.kind}"; known kinds: ${VAULT_KINDS.join(", ")}`);
  for (const k of ["from", "to"] as const) if (query[k] && Number.isNaN(Date.parse(query[k]!))) throw new VaultQueryError(`vault.search(): ${k} must be a date like "2026-12-01"`);
  if (o.fields != null) {
    if (typeof o.fields !== "object" || Array.isArray(o.fields)) throw new VaultQueryError("vault.search(): fields is an object of data card values");
    query.fields = {};
    for (const [k, x] of Object.entries(o.fields as Record<string, unknown>)) {
      if (typeof x !== "string") throw new VaultQueryError(`vault.search(): fields.${k} must be a text`);
      query.fields[k] = x;
    }
  }
  const folder = o.folder == null ? "" : String(o.folder);
  return { query, folder: folder.trim().replace(/^\/+|\/+$/g, "") };
}

const inFolder = (f: FileRec, folder: string) => !folder || f.path.toLowerCase().startsWith(`${folder.toLowerCase()}/`);

/** Answers one request of a run (FR-SC-181/182). */
export async function vaultQuery(v: Vault, r: VaultOp): Promise<unknown> {
  switch (r.op) {
    case "search": {
      const { query, folder } = searchQuery(r.q);
      return (await v.search(query)).filter(f => inFolder(f, folder) && !f.outputOf).map(f => fileInfo(v, f)).sort((a, b) => a.path.localeCompare(b.path));
    }
    case "files": {
      const folder = String(r.folder ?? "").trim().replace(/^\/+|\/+$/g, "");
      return (await v.files()).filter(f => inFolder(f, folder)).map(f => fileInfo(v, f));
    }
    case "file": return fileInfo(v, findFile(await v.files(), r.ref));
    case "history": {
      const f = findFile(await v.files(), r.ref);
      return f.versions.map(x => ({ version: x.n, revision: v.revAt(f, x.n) ?? null, state: x.state, date: x.at, user: x.user, comment: x.comment }));
    }
    case "whereUsed": return (await v.whereUsed(findFile(await v.files(), r.ref).id)).map(treeOf);
    case "contains": return (await v.contains(findFile(await v.files(), r.ref).id)).children.map(treeOf);
  }
  throw new VaultQueryError("Unknown vault request");
}

/** What a macro is told at the start (FR-SC-180): `f` = the vault file on screen, `shown` = its version there. */
export function vaultIntro(v: Vault, f: FileRec | null, shown: number | null): VaultIntro {
  return {
    name: v.info.name, user: v.user,
    current: f ? fileInfo(v, f) : null,
    latestShown: !f || shown == null || shown >= v.latest(f).n,
    commentRequired: !!v.info.commentRequired,
    canCheckOut: !!f && !v.locked && v.stateOf(f.state).checkout,
  };
}

/** A vault error as English text (macro messages stay English, like JS errors). */
export function englishError(e: unknown): string {
  const x = e as { key?: unknown; params?: Record<string, unknown>; message?: string };
  if (typeof x?.key === "string") return x.key.replace(/\{(\w+)\}/g, (m, k: string) => (x.params && k in x.params ? String(x.params[k]) : m));
  return x?.message || String(e);
}
