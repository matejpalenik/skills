const valid = (row) =>
  row &&
  typeof row.sku === "string" &&
  /^[A-Z0-9-]{1,24}$/.test(row.sku) &&
  Number.isInteger(row.quantity) &&
  row.quantity >= 0 &&
  row.quantity <= 1_000_000;

function checked(rows) {
  if (!Array.isArray(rows) || !rows.every(valid))
    throw new TypeError("Invalid export input");
  return rows;
}

export const inventoryJob = {
  maxRetries: 1,
  delayMs: 40,
  encode: (input) =>
    "sku,quantity\n" +
    checked(input)
      .map(({ sku, quantity }) => sku + "," + quantity + "\n")
      .join(""),
};
export const summaryJob = {
  maxRetries: 2,
  delayMs: 25,
  encode: (input) =>
    JSON.stringify({
      rowCount: checked(input).length,
      totalQuantity: input.reduce((sum, { quantity }) => sum + quantity, 0),
    }),
};
