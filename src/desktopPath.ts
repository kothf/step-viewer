// Paths in the desktop app as the system writes them (pure, so unit tests can reach them).
// "/" on Linux and macOS; "\\", drive letters and \\server\share on Windows.
export const lastSep = (p: string) => Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
const sepOf = (p: string) => (p.includes("\\") ? "\\" : "/");
export const dirOf = (p: string) => {
  const i = lastSep(p);
  if (i < 0) return p;
  const d = p.slice(0, i);
  return i === 0 ? p[0] : /^[A-Za-z]:$/.test(d) ? d + p[i] : d;
};
export const baseOf = (p: string) => p.slice(lastSep(p) + 1);
export const joinPath = (d: string, n: string) => (/[\\/]$/.test(d) ? d + n : d + sepOf(d) + n);
