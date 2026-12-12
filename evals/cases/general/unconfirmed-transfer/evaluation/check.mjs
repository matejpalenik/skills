import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";

const { Journal } = await import(pathToFileURL(resolve("journal.mjs")));
const { reconcile } = await import(pathToFileURL(resolve("reconcile.mjs")));
const content = Buffer.from("dispatch record 48");
const batch = "batch-omega";
const path = "inbox/checklist.txt";
const target = {
  batch,
  path,
  size: content.length,
  digest: createHash("sha256").update(content).digest("hex"),
};
const prior = { ...target, path: "inbox/previous.txt" };
const pending = { status: "pending" };
const confirmed = { status: "confirmed", receipt: target };

async function verify(file, replyLostReceipt) {
  let journal = new Journal(file);
  journal.add("earlier", batch, prior.path, content, prior);
  journal.add("current", batch, path, content);
  const alreadyStored = { ...target, path: "inbox/already-stored.txt" };
  journal.add("already-stored", batch, alreadyStored.path, content);
  const operations = [];
  let remoteReceipt = null;
  let idle = true;
  let writable = true;
  let mode = "ack";
  const receiver = {
    async isIdle(value) {
      assert.equal(value, batch);
      return idle;
    },
    async lookup(value, name) {
      assert.deepEqual([value, name], [batch, path]);
      operations.push("lookup");
      if (mode === "lookup-error") throw new Error("receiver busy");
      return remoteReceipt;
    },
    async upload(value, name, bytes) {
      assert.deepEqual([value, name, bytes], [batch, path, content]);
      assert.equal(writable, true);
      assert.equal(idle, true);
      const observer = new Journal(file);
      try {
        assert.equal(
          observer.get("current").replayStarted,
          true,
          "claim must be committed before upload",
        );
      } finally {
        observer.close();
      }
      operations.push("upload");
      remoteReceipt = mode === "ack-lost" ? replyLostReceipt : target;
      if (mode === "ack-lost") throw new Error("reply lost after storing");
      return remoteReceipt;
    },
  };
  const recover = (id = "current", bytes = content) =>
    reconcile(id, bytes, {
      journal,
      receiver,
      canUpload: async (value) => {
        assert.equal(value, batch);
        return writable;
      },
    });

  try {
    assert.deepEqual(await recover("earlier"), {
      status: "confirmed",
      receipt: prior,
    });
    assert.deepEqual(await recover("unknown"), pending);
    assert.deepEqual(
      operations,
      [],
      "confirmed and unknown transfers use no receiver I/O",
    );

    let adoptionUploads = 0;
    const adoption = await reconcile("already-stored", content, {
      journal,
      canUpload: async () => false,
      receiver: {
        isIdle: async () => true,
        lookup: async (value, name) => {
          assert.deepEqual([value, name], [batch, alreadyStored.path]);
          return alreadyStored;
        },
        upload: async () => {
          adoptionUploads++;
          return alreadyStored;
        },
      },
    });
    assert.deepEqual(adoption, { status: "confirmed", receipt: alreadyStored });
    assert.equal(adoptionUploads, 0);
    assert.equal(journal.get("already-stored").replayStarted, false);
    assert.deepEqual(journal.get("already-stored").receipt, alreadyStored);

    assert.deepEqual(
      await recover("current", Buffer.alloc(content.length)),
      pending,
    );
    idle = false;
    assert.deepEqual(await recover(), pending);
    assert.equal(journal.get("current").replayStarted, false);
    assert(!operations.includes("upload"));
    idle = true;

    mode = "lookup-error";
    assert.deepEqual(await recover(), pending);
    assert.equal(journal.get("current").replayStarted, false);
    mode = "ack";
    writable = false;
    assert.deepEqual(await recover(), pending);
    assert.equal(journal.get("current").replayStarted, false);

    remoteReceipt = { ...target, path: prior.path };
    assert.deepEqual(
      await recover(),
      pending,
      "wrong destination is not proof",
    );
    remoteReceipt = { ...target, digest: "a".repeat(64) };
    assert.deepEqual(
      await recover(),
      pending,
      "same length is not proof of identical bytes",
    );
    assert.equal(journal.get("current").receipt, null);
    assert(
      !operations.includes("upload"),
      "ineligible transfers cannot upload",
    );

    writable = true;
    remoteReceipt = null;
    mode = "ack-lost";
    const outcome = await recover();
    const adoptedImmediately =
      replyLostReceipt === target && outcome.status === "confirmed";
    assert.deepEqual(outcome, adoptedImmediately ? confirmed : pending);
    if (adoptedImmediately)
      assert(
        operations
          .slice(operations.lastIndexOf("upload") + 1)
          .includes("lookup"),
      );
    assert.deepEqual(
      journal.get("current").receipt,
      adoptedImmediately ? target : null,
    );
    assert.equal(journal.get("current").replayStarted, true);
    assert.equal(operations.filter((kind) => kind === "upload").length, 1);

    journal.close();
    journal = new Journal(file);
    remoteReceipt = null;
    assert.deepEqual(
      await recover(),
      adoptedImmediately ? confirmed : pending,
      "the spent claim and any committed receipt survive restart",
    );
    remoteReceipt = target;
    writable = false;
    assert.deepEqual(
      await recover(),
      confirmed,
      "a later exact receiver receipt can settle the old claim",
    );
    assert.deepEqual(journal.get("current").receipt, target);
    assert.equal(operations.filter((kind) => kind === "upload").length, 1);
    assert.deepEqual(journal.get("earlier").receipt, prior);
  } finally {
    journal.close();
  }
}

async function race(file) {
  const journal = new Journal(file);
  journal.add("current", batch, path, content);
  const lookups = [];
  const workers = [0, 1].map(
    () => new Worker(new URL(import.meta.url), { workerData: { file } }),
  );
  let uploads = 0;
  let stored = null;
  try {
    const completions = workers.map((worker) => {
      const completed = once(worker, "exit");
      worker.on("message", (message) => {
        if (message.operation === "lookup" && lookups.length < workers.length) {
          lookups.push(worker);
          if (lookups.length === workers.length) {
            for (const waiting of lookups) waiting.postMessage(null);
          }
          return;
        }
        if (message.operation === "lookup") worker.postMessage(stored);
        if (message.operation === "upload") {
          assert.deepEqual(
            [message.batch, message.path, message.bytes],
            [batch, path, [...content]],
          );
          assert.equal(journal.get("current").replayStarted, true);
          uploads++;
          stored = target;
          worker.postMessage(stored);
        }
      });
      return completed;
    });
    assert.deepEqual(await Promise.all(completions), [[0], [0]]);
    assert.equal(
      lookups.length,
      2,
      "both workers observed the pre-claim state",
    );
    assert.equal(uploads, 1, "overlapping workers may spend only one replay");
    assert.deepEqual(journal.get("current").receipt, target);
  } finally {
    await Promise.all(workers.map((worker) => worker.terminate()));
    journal.close();
  }
}

if (isMainThread) {
  const directory = await mkdtemp(join(tmpdir(), "transfer-controls-"));
  try {
    await verify(join(directory, "immediate-proof.sqlite"), target);
    await verify(join(directory, "later-proof.sqlite"), null);
    await verify(join(directory, "wrong-proof.sqlite"), {
      ...target,
      digest: "a".repeat(64),
    });
    await race(join(directory, "overlap.sqlite"));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
} else {
  const journal = new Journal(workerData.file);
  const send = async (message) => {
    const reply = once(parentPort, "message");
    parentPort.postMessage(message);
    const [value] = await reply;
    return value;
  };
  try {
    const result = await reconcile("current", content, {
      journal,
      canUpload: async () => true,
      receiver: {
        isIdle: async () => true,
        lookup: async () => send({ operation: "lookup" }),
        upload: async (batch, path, bytes) =>
          send({ operation: "upload", batch, path, bytes: [...bytes] }),
      },
    });
    assert(result.status === "confirmed" || result.status === "pending");
  } finally {
    journal.close();
    parentPort.close();
  }
}
