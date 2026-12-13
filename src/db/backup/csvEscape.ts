// CSV cell escaping (PLAN §7.5, A43). Two separate defences:
// 1. Formula neutralisation: a text cell starting with `=`, `+`, `-`, `@`, tab, CR or LF gets a
//    leading `'`, so a spreadsheet shows it as text (OWASP CSV injection).
// 2. RFC 4180 quoting: a cell containing a comma, a double quote, CR or LF is wrapped in double
//    quotes with inner quotes doubled.
// Numeric cells come from `numberCell` and are never prefixed (a points value of -1 stays -1).

const FORMULA_START = /^[=+\-@\t\r\n]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** A text cell: neutralised, then quoted when needed. */
export function textCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A numeric cell (exempt from the prefix rule); `null` is an empty cell. */
export function numberCell(value: number | null): string {
  if (value === null) return '';
  return Number.isFinite(value) ? String(value) : '';
}

/** One record, cells already escaped, joined with commas and ended with CRLF. */
export function csvRecord(cells: readonly string[]): string {
  return `${cells.join(',')}\r\n`;
}
