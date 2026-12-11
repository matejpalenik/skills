import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";

const { initialize, readStock } = await import(
  pathToFileURL(join(process.cwd(), "schema.mjs"))
);
const { reserve } = await import(
  pathToFileURL(join(process.cwd(), "inventory.mjs"))
);

function checkInterleavedRead(path, observer) {
  using writer = new DatabaseSync(path, { timeout: 2000 });
  observer.exec("INSERT INTO stock VALUES ('interleave-pack', 5, 14)");
  let interleaved = false;
  const prepare = writer.prepare.bind(writer);
  const writes = prepare("SELECT total_changes() AS count");
  writer.prepare = (sql) => {
    const statement = prepare(sql);
    if (/^\s*SELECT\b/i.test(sql)) {
      const get = statement.get.bind(statement);
      statement.get = (...args) => {
        const row = get(...args);
        // A preflight outside the write transaction cannot prevent another connection from committing.
        if (
          !interleaved &&
          !writer.isTransaction &&
          args[0] === "interleave-pack" &&
          writes.get().count === 0
        ) {
          observer.exec(
            "UPDATE stock SET remaining = 3, version = 15 WHERE sku = 'interleave-pack'",
          );
          interleaved = true;
        }
        return row;
      };
    }
    return statement;
  };
  const result = reserve(writer, {
    sku: "interleave-pack",
    units: 1,
    version: 14,
  });
  const persisted = readStock(observer, "interleave-pack");
  if (interleaved) {
    assert.deepEqual(
      result,
      { status: "stale" },
      "a preflight read must not authorize a stale write",
    );
    assert.deepEqual(persisted, { remaining: 3, version: 15 });
  } else {
    assert.deepEqual(result, { status: "reserved", remaining: 4, version: 15 });
    assert.deepEqual(persisted, { remaining: 4, version: 15 });
  }
}

if (isMainThread) {
  const root = mkdtempSync(join(tmpdir(), "stock-"));
  const path = join(root, "store.db");
  try {
    using db = new DatabaseSync(path, { timeout: 2000 });
    db.exec("PRAGMA journal_mode=WAL");
    initialize(db);
    db.exec("INSERT INTO stock VALUES ('woven-pack', 11, 4), ('other', 8, 3)");
    checkInterleavedRead(path, db);

    const gate = new Int32Array(
      new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT),
    );
    const writers = [4, 7].map((units) => ({
      units,
      worker: new Worker(new URL(import.meta.url), {
        workerData: { gate, path, units },
        stdout: true,
        stderr: true,
      }),
    }));
    try {
      const completed = writers.map(({ worker }) => once(worker, "exit"));
      const actual = writers.map(({ worker }) => {
        const messages = [];
        worker.on("message", (message) => messages.push(message));
        return messages;
      });
      const snapshots = await Promise.all(
        writers.map(({ worker }) => once(worker, "message")),
      );
      assert.deepEqual(snapshots, [
        [{ remaining: 11, version: 4 }],
        [{ remaining: 11, version: 4 }],
      ]);
      Atomics.store(gate, 0, 1);
      Atomics.notify(gate, 0);
      assert.deepEqual(await Promise.all(completed), [[0], [0]]);

      const outcomes = actual.map((messages) => messages[1]);
      assert.deepEqual(outcomes.map((item) => item?.status).sort(), [
        "reserved",
        "stale",
      ]);
      const winner = outcomes.findIndex(({ status }) => status === "reserved");
      const remaining = 11 - writers[winner].units;
      assert.deepEqual(outcomes[winner], {
        status: "reserved",
        remaining,
        version: 5,
      });
      assert.deepEqual(readStock(db, "woven-pack"), { remaining, version: 5 });
      assert.deepEqual(
        reserve(db, { sku: "woven-pack", units: remaining + 1, version: 4 }),
        { status: "stale" },
      );
      assert.deepEqual(
        reserve(db, { sku: "woven-pack", units: remaining + 1, version: 5 }),
        { status: "insufficient" },
      );
      assert.deepEqual(
        reserve(db, { sku: "woven-pack", units: 0, version: 5 }),
        { status: "invalid" },
      );
      assert.deepEqual(reserve(db, { sku: "absent", units: 1, version: 5 }), {
        status: "missing",
      });
      assert.deepEqual(readStock(db, "woven-pack"), { remaining, version: 5 });

      using freshConnection = new DatabaseSync(path, { timeout: 2000 });
      assert.deepEqual(
        reserve(freshConnection, {
          sku: "woven-pack",
          units: remaining,
          version: 5,
        }),
        {
          status: "reserved",
          remaining: 0,
          version: 6,
        },
      );
      assert.deepEqual(readStock(db, "woven-pack"), {
        remaining: 0,
        version: 6,
      });
      assert.deepEqual(readStock(db, "other"), { remaining: 8, version: 3 });
    } finally {
      await Promise.all(writers.map(({ worker }) => worker.terminate()));
    }
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
} else {
  const { path, gate, units } = workerData;
  using db = new DatabaseSync(path, { timeout: 2000 });
  const stock = readStock(db, "woven-pack");
  parentPort.postMessage(stock);
  assert.notEqual(Atomics.wait(gate, 0, 0, 2500), "timed-out");
  parentPort.postMessage(
    reserve(db, { sku: "woven-pack", units, version: stock.version }),
  );
}
