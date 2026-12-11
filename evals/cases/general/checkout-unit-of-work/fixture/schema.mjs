export function initialize(db) {
  db.exec(`
    CREATE TABLE orders (id TEXT PRIMARY KEY, cents INTEGER NOT NULL CHECK (cents > 0)) STRICT;
    CREATE TABLE outbox (id TEXT PRIMARY KEY REFERENCES orders(id), kind TEXT NOT NULL) STRICT;
  `);
}
