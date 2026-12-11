export function decodeRow(row) {
  const fields = row.split(",");
  const sku = fields[0].trim();
  const unitsText = fields[1]?.trim();
  const units = Number(unitsText);
  if (fields.length !== 2 || !sku || !/^\d+$/.test(unitsText) ||
      !Number.isSafeInteger(units) || units < 1) {
    throw new Error("invalid-inventory-row");
  }
  return { sku, units };
}
