/**
 * Minimal RFC 4180 CSV writer.
 *
 * Values are escaped conservatively: a cell that starts with a formula
 * character is prefixed with an apostrophe so a spreadsheet cannot execute
 * it.
 */
const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (text.length > 0 && FORMULA_PREFIXES.includes(text[0])) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return `${lines.join("\r\n")}\r\n`;
}
