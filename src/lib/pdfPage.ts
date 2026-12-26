/**
 * Page 1 of a PDF as a picture, drawn in the browser, so a person can compare
 * each extracted rule with the real page. Nothing is sent anywhere.
 */
export async function pdfPageUrl(file: File): Promise<string | null> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const page = await (await task.promise).getPage(1);
      const viewport = page.getViewport({ scale: 1200 / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      return png ? URL.createObjectURL(png) : null;
    } finally {
      await task.destroy();
    }
  } catch (e) {
    console.warn("[rangmanch] could not draw the PDF page:", e instanceof Error ? e.message : e);
    return null;
  }
}
