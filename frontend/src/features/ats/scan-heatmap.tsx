import { useEffect, useRef, useState } from "react";
import type { ScanLine, ScanReport } from "@/features/ats/scan-types";
import { cn } from "@/lib/utils";

export type ScanMode = "heat" | "order" | "plain";

/** Blue (barely noticed) through green and yellow to red (looked at first). */
const heatColor = (heat: number, alpha: number) => `hsla(${Math.round(240 - 240 * heat)}, 95%, 50%, ${alpha})`;

async function loadPdf(data: ArrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ data }).promise;
}

function Page({ pdf, index, report, mode, highlight }: { pdf: Awaited<ReturnType<typeof loadPdf>>; index: number; report: ScanReport; mode: ScanMode; highlight: Set<number> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const heat = useRef<HTMLCanvasElement>(null);
  const { width, height } = report.pages[index];
  const lines = report.lines.map((line, i) => ({ line, i })).filter(({ line }) => line.page === index);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const page = await pdf.getPage(index + 1);
      const scale = 2;
      const viewport = page.getViewport({ scale });
      const target = canvas.current;
      if (!target || cancelled) return;
      target.width = viewport.width;
      target.height = viewport.height;
      await page.render({ canvas: target, canvasContext: target.getContext("2d")!, viewport }).promise;
    })();
    return () => void (cancelled = true);
  }, [pdf, index]);

  useEffect(() => {
    const target = heat.current;
    if (!target) return;
    const scale = 2;
    target.width = width * scale;
    target.height = height * scale;
    const ctx = target.getContext("2d")!;
    ctx.clearRect(0, 0, target.width, target.height);
    if (mode !== "heat") return;
    ctx.filter = "blur(14px)";
    for (const { line } of lines) {
      const top = (height - line.y - line.size * 0.85) * scale;
      ctx.fillStyle = heatColor(line.heat, 0.25 + 0.5 * line.heat);
      ctx.fillRect(line.x0 * scale, top, (line.x1 - line.x0) * scale, line.size * 1.3 * scale);
    }
  }, [lines, width, height, mode]);

  const box = (line: ScanLine) => ({
    left: `${(line.x0 / width) * 100}%`,
    top: `${((height - line.y - line.size * 0.85) / height) * 100}%`,
    width: `${((line.x1 - line.x0) / width) * 100}%`,
    height: `${((line.size * 1.25) / height) * 100}%`,
  });

  return (
    <div className="relative overflow-hidden rounded-2xl border bg-white shadow-xl shadow-black/5" style={{ aspectRatio: `${width} / ${height}` }}>
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-label={`Resume page ${index + 1}`} />
      <canvas ref={heat} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full mix-blend-multiply" />
      {lines.map(({ line, i }) => (
        <div key={i} title={`${line.seen ? `Read #${line.order}` : "Probably skipped"} · attention ${Math.round(line.heat * 100)}%`} style={box(line)}
          className={cn("absolute rounded-sm", highlight.has(i) && "ring-2 ring-brand ring-offset-1 bg-brand/10")}>
          {mode === "order" && line.seen && (
            <span className="absolute -left-1 top-1/2 grid size-4 -translate-x-full -translate-y-1/2 place-items-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">{line.order}</span>
          )}
          {mode === "order" && !line.seen && <span className="absolute inset-0 bg-white/60" />}
        </div>
      ))}
    </div>
  );
}

/** The resume PDF with predicted first-scan attention drawn over it. */
export function ScanHeatmap({ data, report, mode, highlight }: { data: ArrayBuffer; report: ScanReport; mode: ScanMode; highlight: Set<number> }) {
  const [pdf, setPdf] = useState<Awaited<ReturnType<typeof loadPdf>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    loadPdf(data.slice(0)).then((doc) => !cancelled && setPdf(doc)).catch((e) => setError(String(e)));
    return () => void (cancelled = true);
  }, [data]);
  if (error) return <p className="text-sm text-destructive">Could not draw the PDF: {error}</p>;
  if (!pdf) return <div className="aspect-[612/792] animate-pulse rounded-2xl bg-muted" />;
  return <div className="grid gap-4">{report.pages.map((_, i) => <Page key={i} pdf={pdf} index={i} report={report} mode={mode} highlight={highlight} />)}</div>;
}
