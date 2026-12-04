/**
 * One CSV cell: quoted, inner quotes doubled, and neutralised against spreadsheet formula
 * injection (a cell starting with = + - @ tab or CR would run as a formula in Excel/Sheets).
 */
export function csvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
