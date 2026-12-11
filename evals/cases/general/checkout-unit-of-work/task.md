The checkout service writes an order and an order-created outbox row in a file-backed SQLite database. A storage error can leave an order visible without its event. Repair the existing checkout Unit of Work.

- Preserve `createUnitOfWork(db).execute(work)` and the synchronous checkout API. Keep one top-level transaction for the two collaborators. The scoped repositories use the supplied connection and must reject writes after the callback returns or throws.
- A successful checkout returns the order ID after both rows are committed. If either write fails, propagate the failure, leave prior orders intact and leave neither new row visible to a separate reader. A caller can retry after the storage fault is removed. Checkout must not retry automatically.
- Preserve the database schema, input validation and duplicate-order behavior. Keep the edits to `unit-of-work.mjs` and an optional `checkout.test.mjs`. Consumers own the open connection. There are no external effects in this fixture.

The repository uses Node 24.15+ with built-in `node:sqlite`. The workspace is read-only when scripts run. Use the allowed temporary directory for databases.
