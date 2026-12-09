/** Data for the printable report (`GET /api/print-report`). */

/** Longest period one report may cover (about ten years). */
export const PRINT_REPORT_MAX_DAYS = 3660;

interface PrintReportBase {
  categoryId: number;
  name: string;
  icon: string;
}

export interface PrintReportRating extends PrintReportBase {
  kind: 'rating';
  minValue: number;
  maxValue: number;
  /** Days with a value in the period. */
  count: number;
  /** Mean rounded to two decimals; null without values. */
  average: number | null;
  lowest: number | null;
  highest: number | null;
  points: { date: string; value: number }[];
}

export interface PrintReportBoolean extends PrintReportBase {
  kind: 'boolean';
  /** Days marked yes. */
  yesDays: number;
  /** Days with any recorded value that are not marked yes ("no" unless marked yes). */
  noDays: number;
}

export interface PrintReportText extends PrintReportBase {
  kind: 'text';
  entries: { date: string; text: string }[];
}

export type PrintReportCategory = PrintReportRating | PrintReportBoolean | PrintReportText;

export interface PrintReportResponse {
  from: string;
  to: string;
  /** Calendar days in the period. */
  periodDays: number;
  /** Days in the period with any recorded value. */
  recordedDays: number;
  /** Active categories in display order. */
  categories: PrintReportCategory[];
}
