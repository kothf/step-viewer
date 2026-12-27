// PDF.js, loaded on first use (reading a drawing for the Assistant, looking at a PDF in the vault).
export async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.mjs?url")).default;
  return pdfjs;
}
