"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileText, LoaderCircle } from "lucide-react";

export function PdfPagePreview({ blob, page, zoom }: { blob: Blob; page: number; zoom: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let loadingTask: { promise: Promise<unknown>; destroy: () => Promise<void> } | null = null;

    async function renderPage() {
      try {
        setStatus("loading");
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const data = new Uint8Array(await blob.arrayBuffer());
        if (cancelled) return;
        loadingTask = pdfjs.getDocument({ data });
        const document = await loadingTask.promise as Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
        const pdfPage = await document.getPage(page);
        const viewport = pdfPage.getViewport({ scale: 1.5 });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("canvas unavailable");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const currentRenderTask = pdfPage.render({ canvas, canvasContext: context, viewport });
        renderTask = currentRenderTask;
        await currentRenderTask.promise;
        if (!cancelled) setStatus("ready");
      } catch (cause) {
        if (!cancelled) {
          console.error("PDF page render failed", cause);
          setStatus("error");
        }
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
      void loadingTask?.destroy();
    };
  }, [blob, page]);

  return (
    <div className="pdf-canvas-wrap" aria-label={"PDF " + page + "ページ"}>
      {status === "loading" && <div className="pdf-render-status"><LoaderCircle size={20} className="spin" /> ページを表示しています</div>}
      {status === "error" && <div className="pdf-render-status error"><AlertTriangle size={20} /> ページを表示できませんでした</div>}
      <canvas ref={canvasRef} className={status === "ready" ? "ready" : ""} style={{ width: `${zoom}%` }} />
    </div>
  );
}

export function TextPageFallback({ text, page }: { text?: string; page: number }) {
  return (
    <div className="text-page-fallback">
      <FileText size={23} />
      <strong>{page}ページの抽出テキスト</strong>
      <p>{text || "PDF本体がこの端末に見つかりません。同じPDFをもう一度追加してください。"}</p>
    </div>
  );
}
