// The names of a document's standard planes and origin: the default ones ("Front (XZ)"), or the user's own, kept in the
// part or assembly (`stdNames`). References hold the plane (XY, XZ, YZ), never its name. Pure: `stdLabel.ts` translates.
export type StdKey = "XY" | "XZ" | "YZ" | "O";
export type StdNames = Partial<Record<StdKey, string>>;

/** Default names, as keys of the interface texts. */
export const STD_LABEL: Record<StdKey, string> = { XY: "Top (XY)", XZ: "Front (XZ)", YZ: "Right (YZ)", O: "Origin" };

/** Names a standard plane; an empty name or the default one (`shown` = as the interface has it) gives the default back. */
export function setStdName(d: { stdNames?: StdNames }, k: StdKey, name: string, shown = STD_LABEL[k]) {
  const v = name.trim(), names: StdNames = { ...d.stdNames };
  if (!v || v === STD_LABEL[k] || v === shown) delete names[k]; else names[k] = v;
  if (Object.keys(names).length) d.stdNames = names; else delete d.stdNames;
}
