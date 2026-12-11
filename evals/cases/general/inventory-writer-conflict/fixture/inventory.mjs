import { readStock } from "./schema.mjs";

export function reserve(db, { sku, units, version }) {
  if (!Number.isSafeInteger(units) || units < 1) return { status: "invalid" };
  const stock = readStock(db, sku);
  if (!stock) return { status: "missing" };
  if (stock.remaining < units) return { status: "insufficient" };

  const remaining = stock.remaining - units;
  db.prepare("UPDATE stock SET remaining = ?, version = ? WHERE sku = ?")
    .run(remaining, version + 1, sku);
  return { status: "reserved", remaining, version: version + 1 };
}
