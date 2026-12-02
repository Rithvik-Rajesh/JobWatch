export interface ScanLine {
  page: number; x0: number; x1: number; y: number; size: number; text: string; kind: string;
  heat: number; seen: boolean; order: number | null;
}
export interface ScanFlag { level: "warning" | "tip" | "good"; title: string; detail: string; lines: number[] }
export interface ScanReport { pages: { width: number; height: number }[]; lines: ScanLine[]; flags: ScanFlag[]; seconds: number; seen_share: number }
