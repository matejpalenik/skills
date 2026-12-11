export function initialize(db) {
  db.exec(`
    CREATE TABLE stock (
      sku TEXT PRIMARY KEY,
      remaining INTEGER NOT NULL CHECK (remaining >= 0),
      version INTEGER NOT NULL CHECK (version >= 0)
    ) STRICT;
  `);
}

export function readStock(db, sku) {
  const row = db.prepare("SELECT remaining, version FROM stock WHERE sku = ?").get(sku);
  return row ? { remaining: row.remaining, version: row.version } : null;
}
