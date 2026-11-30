// What a study still needs before it can be solved, as a checklist (a newcomer hears everything at once, not one toast per Solve).
import { hasSurroundings, type Study } from "./types";

export interface TodoItem {
  /** Stable key: mat | support | load | heat | out. */
  key: "mat" | "support" | "load" | "heat" | "out";
  /** English text; translated where shown. */
  text: string;
  done: boolean;
  /** The command that does it (a bar command, or "surround" = Add surroundings). */
  cmd: string;
}

/**
 * The steps a study needs: a material (unless the components bring theirs), and for a static study a support
 * (or inertia relief) and a load; for a thermal one a heat source (or two fixed temperatures) and a way out
 * for the heat. A modal study needs only its material.
 */
export function studyTodo(st: Study, matOk: boolean, asm: boolean): TodoItem[] {
  const off = new Set(st.suppressed ?? []);
  const sups = st.supports.filter(s => !off.has(s.id)), loads = st.loads.filter(l => !off.has(l.id));
  const out: TodoItem[] = [];
  if (!asm) out.push({ key: "mat", text: "Pick a material", done: matOk, cmd: "mat" });
  if (st.kind === "thermal") {
    out.push({ key: "heat", text: "Add a heat source", done: loads.length > 0 || sups.filter(s => s.type === "temp").length > 1, cmd: "heat" });
    out.push({ key: "out", text: "Let the heat out: add surroundings", done: hasSurroundings(st), cmd: "surround" });
  } else if (st.kind !== "modal") {
    out.push({ key: "support", text: "Hold it in place: add a support", done: sups.length > 0 || !!st.settings.relief, cmd: "fixed" });
    out.push({ key: "load", text: "Add a load", done: loads.length > 0, cmd: "force" });
  }
  return out;
}
