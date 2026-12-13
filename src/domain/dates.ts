import type { DateStr } from './types';

export type RangePreset = '1m' | '3m' | '6m' | '1y' | 'all';
export type DateRange = { start: DateStr; end: DateStr };
export type YearMonth = { year: number; month: number };

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateStr(d: Date): DateStr {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 以本地時區解析，不可用 Date.parse（會被當成 UTC）。 */
export function parseDate(d: DateStr): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
}

export const todayStr = (now: Date = new Date()) => toDateStr(now);

export function addDays(d: DateStr, n: number): DateStr {
  const dt = parseDate(d);
  dt.setDate(dt.getDate() + n);
  return toDateStr(dt);
}

export const yearOf = (d: DateStr) => d.slice(0, 4);

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
export const weekdayLabel = (d: DateStr) => WEEKDAYS[parseDate(d).getDay()];

const firstOfMonth = (y: number, m: number) => `${y}-${pad(m)}-01`;

function monthsBack(today: DateStr, back: number): DateStr {
  const t = parseDate(today);
  const d = new Date(t.getFullYear(), t.getMonth() - back, 1);
  return toDateStr(d);
}

const PRESET_MONTHS: Record<Exclude<RangePreset, 'all'>, number> = { '1m': 1, '3m': 3, '6m': 6, '1y': 12 };

export function rangeFor(p: RangePreset, today: DateStr, earliest: DateStr): DateRange {
  if (p === 'all') {
    const cur = monthsBack(today, 0);
    const e = firstOfMonth(Number(earliest.slice(0, 4)), Number(earliest.slice(5, 7)));
    return { start: e < cur ? e : cur, end: today };
  }
  return { start: monthsBack(today, PRESET_MONTHS[p] - 1), end: today };
}

export function monthsInRange(r: DateRange): YearMonth[] {
  const out: YearMonth[] = [];
  let y = Number(r.start.slice(0, 4));
  let m = Number(r.start.slice(5, 7));
  const endKey = r.end.slice(0, 7);
  while (`${y}-${pad(m)}` <= endKey) {
    out.push({ year: y, month: m });
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

export function daysInRange(r: DateRange): DateStr[] {
  const out: DateStr[] = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 每列 7 格，週一開始；月份外的格子為 null。 */
export function monthGrid(year: number, month: number): (DateStr | null)[][] {
  const first = new Date(year, month - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month, 0).getDate();
  const cells: (DateStr | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const rows: (DateStr | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}
