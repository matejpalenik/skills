export function preview(lines) {
  return lines.map((line) => Math.round(line.unit * line.quantity * (100 - line.discount) / 100));
}
export function invoice(lines) {
  return lines.reduce((sum, line) => sum + Math.round(line.unit * line.quantity * (100 - line.discount) / 100), 0);
}
