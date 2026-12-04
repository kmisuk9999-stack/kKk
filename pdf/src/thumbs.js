/* ==========================================================================
   Quire — lazy thumbnail renderer (PDF.js is only fetched when needed)
   ========================================================================== */

let loader = null;

function loadPdfjs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = new URL('../assets/vendor/pdf.min.js', import.meta.url).href;
      tag.onload = () => {
        const lib = window.pdfjsLib;
        if (!lib) { reject(new Error('PDF.js did not initialise.')); return; }
        lib.GlobalWorkerOptions.workerSrc = new URL('../assets/vendor/pdf.worker.min.js', import.meta.url).href;
        resolve(lib);
      };
      tag.onerror = () => reject(new Error('PDF.js could not be loaded.'));
      document.head.appendChild(tag);
    });
  }
  return loader;
}

/**
 * Render page thumbnails one at a time and hand each canvas to the caller.
 *
 * @param {Uint8Array} bytes  a copy is made, because PDF.js detaches its buffer
 * @param {{pageCount: number, targetWidth?: number, max?: number,
 *          onPage: (index: number, canvas: HTMLCanvasElement) => void,
 *          onProgress?: (done: number, total: number) => void}} opts
 */
export function renderThumbnails(bytes, opts) {
  const { pageCount, targetWidth = 220, max = 160, onPage, onProgress } = opts;
  let cancelled = false;
  const total = Math.min(pageCount, max);

  const done = (async () => {
    const lib = await loadPdfjs();
    if (cancelled) return;
    const doc = await lib.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
      disableAutoFetch: true,
    }).promise;
    try {
      for (let pageNo = 1; pageNo <= total; pageNo++) {
        if (cancelled) return;
        const page = await doc.getPage(pageNo);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2.2, Math.max(0.35, targetWidth / base.width));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
        page.cleanup();
        if (cancelled) return;
        onPage(pageNo - 1, canvas);
        if (onProgress) onProgress(pageNo, total);
      }
    } finally {
      doc.destroy();
    }
  })();

  return { cancel() { cancelled = true; }, done };
}
