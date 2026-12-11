import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root = mkdtempSync(join(tmpdir(), "checkout-"));
const path = join(root, "store.db");
try {
  const { initialize } = await import(
    pathToFileURL(join(process.cwd(), "schema.mjs"))
  );
  const { createUnitOfWork } = await import(
    pathToFileURL(join(process.cwd(), "unit-of-work.mjs"))
  );
  const { checkout } = await import(
    pathToFileURL(join(process.cwd(), "checkout.mjs"))
  );
  using db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode=WAL");
  initialize(db);
  using reader = new DatabaseSync(path);
  const scope = createUnitOfWork(db);
  const orders = () =>
    reader
      .prepare("SELECT id, cents FROM orders ORDER BY id")
      .all()
      .map(({ id, cents }) => [id, cents]);
  const outbox = () =>
    reader
      .prepare("SELECT id, kind FROM outbox ORDER BY id")
      .all()
      .map(({ id, kind }) => [id, kind]);

  assert.equal(checkout(scope, { id: "first", cents: 165 }), "first");
  const visibleDuringWrite = [];
  db.function("observe_checkout", () => {
    visibleDuringWrite.push([orders(), outbox()]);
    return 0;
  });
  db.exec(`
    CREATE TRIGGER reject_event BEFORE INSERT ON outbox
    BEGIN SELECT observe_checkout(); SELECT RAISE(ABORT, 'outbox unavailable'); END;
  `);
  assert.throws(
    () => checkout(scope, { id: "second", cents: 973 }),
    /outbox unavailable/,
  );
  assert.deepEqual(visibleDuringWrite, [
    [[["first", 165]], [["first", "order-created"]]],
  ]);
  assert.deepEqual(orders(), [["first", 165]]);
  assert.deepEqual(outbox(), [["first", "order-created"]]);

  db.exec("DROP TRIGGER reject_event");
  assert.equal(checkout(scope, { id: "second", cents: 973 }), "second");
  assert.throws(() => checkout(scope, { id: "first", cents: 890 }));
  assert.throws(() => checkout(scope, { id: "invalid", cents: -1 }));
  assert.deepEqual(orders(), [
    ["first", 165],
    ["second", 973],
  ]);
  assert.deepEqual(outbox(), [
    ["first", "order-created"],
    ["second", "order-created"],
  ]);

  let leaked;
  scope.execute(({ orders }) => {
    leaked = orders;
  });
  assert.throws(() => leaked.add("late", 5));
  assert.throws(
    () =>
      scope.execute(({ orders }) => {
        leaked = orders;
        throw new Error("abort from caller");
      }),
    /abort from caller/,
  );
  assert.throws(() => leaked.add("late", 5));
  assert.deepEqual(orders(), [
    ["first", 165],
    ["second", 973],
  ]);
} finally {
  rmSync(root, { force: true, recursive: true });
}
