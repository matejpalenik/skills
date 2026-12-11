import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export function fingerprint(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export class Journal {
  #db;

  constructor(location) {
    this.#db = new DatabaseSync(location);
    this.#db.exec(`
      PRAGMA busy_timeout = 1500;
      CREATE TABLE IF NOT EXISTS transfers (
        id TEXT PRIMARY KEY,
        batch TEXT NOT NULL,
        path TEXT NOT NULL,
        size INTEGER NOT NULL,
        digest TEXT NOT NULL,
        replay_started INTEGER NOT NULL DEFAULT 0,
        receipt TEXT
      );
    `);
  }

  add(id, batch, path, bytes, receipt = null) {
    this.#db
      .prepare("INSERT INTO transfers (id, batch, path, size, digest, receipt) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, batch, path, bytes.length, fingerprint(bytes), receipt ? JSON.stringify(receipt) : null);
  }

  get(id) {
    const row = this.#db.prepare("SELECT * FROM transfers WHERE id = ?").get(id);
    return row
      ? {
          id: row.id,
          batch: row.batch,
          path: row.path,
          size: row.size,
          digest: row.digest,
          replayStarted: Boolean(row.replay_started),
          receipt: row.receipt === null ? null : JSON.parse(row.receipt),
        }
      : null;
  }

  claimReplay(id) {
    const outcome = this.#db
      .prepare("UPDATE transfers SET replay_started = 1 WHERE id = ? AND replay_started = 0 AND receipt IS NULL")
      .run(id);
    return outcome.changes === 1;
  }

  acknowledge(id, receipt) {
    this.#db
      .prepare("UPDATE transfers SET receipt = ? WHERE id = ? AND receipt IS NULL")
      .run(JSON.stringify(receipt), id);
  }

  close() {
    this.#db.close();
  }
}
