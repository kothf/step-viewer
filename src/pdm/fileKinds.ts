// Which of a vault's files the vault shows itself (fileView.ts), and which go to the app (FR-PDM-004).
export type ViewKind = "pdf" | "image" | "text" | "none";
export const IMAGES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml", avif: "image/avif" };
const TEXTS = new Set(["txt", "md", "log", "csv", "json", "xml", "yaml", "yml", "ini"]);
const OTHERS = new Set(["doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf", "dwg", "heic", "tif", "tiff", "psd", "eps", "mp4", "mov", "avi", "mkv", "webm", "mp3", "wav", "7z", "rar"]);
export const extOf = (path: string) => /\.([^./]+)$/.exec(path)?.[1].toLowerCase() ?? "";

/** How the vault shows a file, or null when it is one for the app (a model, a board, a drill file named .txt). */
export function viewKind(path: string, data?: Uint8Array): ViewKind | null {
  const ext = extOf(path);
  if (ext === "pdf") return "pdf";
  if (ext in IMAGES) return "image";
  if (OTHERS.has(ext)) return "none";
  if (!TEXTS.has(ext)) return null;
  // Gerber and drill files are often called .txt; a board's heat sources are a CSV
  const head = data ? new TextDecoder().decode(data.subarray(0, 2000)) : "";
  return /^\s*M48\b|^\s*%?\s*(%FS|%MO|G04\b)|\bp_total_W\b/m.test(head) ? null : "text";
}

/** Two names of one kind of file. */
export function sameType(a: string, b: string) {
  const one = (x: string) => ({ jpeg: "jpg", stp: "step", igs: "iges", tiff: "tif", yml: "yaml" } as Record<string, string>)[x] ?? x;
  return one(extOf(a)) === one(extOf(b));
}
