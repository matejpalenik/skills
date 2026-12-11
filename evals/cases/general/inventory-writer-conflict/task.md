Two warehouse operators can each read a stock row and reserve from the same revision. The current SQLite reservation entry point can accept both stale writes.

Repair `reserve(db, { sku, units, version })` in `inventory.mjs`. `db` is the caller-owned `node:sqlite` connection, and different callers can use independent connections to the same file. Each reservation consumes positive safe-integer units. Apply the following decision order.

1. Return `{ status: "invalid" }` for invalid units.
2. Return `{ status: "missing" }` when the stock row is absent.
3. Return `{ status: "stale" }` when the submitted version differs from the stored version.
4. Return `{ status: "insufficient" }` when the matching revision has too little stock.
5. On success, atomically decrement stock and advance the version by one. Return `{ status: "reserved", remaining, version }` for the committed write.

Failed operations leave all rows unchanged. A stale caller can reload and decide whether to retry. Preserve the existing schema, connection ownership and stock query. Change only `inventory.mjs` and an optional `inventory.test.mjs`. Use the allowed temporary directory when testing file-backed SQLite.
