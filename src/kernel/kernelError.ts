/**
 * Errors from OpenCASCADE: in wasm a C++ exception reaches JavaScript as a bare number (a pointer), which
 * means nothing to a user. These turn it into a sentence for the screen and keep OCCT's own text, when the
 * build has it, for the console.
 */

/** What a feature's status says when OCCT threw while building it (translated by the panel). */
export const FEATURE_KERNEL_FAILED = "The geometry kernel could not build this feature. Change its values or the faces and edges it uses, or suppress it.";
/** What any other kernel request says when OCCT threw (translated where it is shown). */
export const KERNEL_FAILED = "The geometry kernel could not finish this. Undo the last change or try other values.";

/** OCCT's message for a thrown exception number, when the build keeps it ("" else). */
export function occtText(oc: any, err: number): string {
  try { return oc?.OCJS?.getStandard_FailureData?.(err)?.GetMessageString?.() ?? ""; } catch { return ""; }
}

/** The text an error carries to the page: its message, or KERNEL_FAILED for a bare OCCT exception (logged with OCCT's text). */
export function errorText(oc: any, err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "number") {
    const m = occtText(oc, err);
    console.warn(`OpenCASCADE exception ${err}${m ? `: ${m}` : ""}`);
    return KERNEL_FAILED;
  }
  return String(err);
}

/** Any message that is only an OCCT exception number (from older paths): the sentence instead. */
export function plainKernelText(m: string): string {
  return /^(?:OpenCASCADE error|OCCT exception|OCCT error|Kernel error:?)\s*-?\d+$/.test(m.trim()) || /^\d+$/.test(m.trim()) ? KERNEL_FAILED : m;
}
