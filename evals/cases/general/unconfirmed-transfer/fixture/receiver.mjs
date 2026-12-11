import { fingerprint } from "./journal.mjs";

export class LocalReceiver {
  #activeBatches = new Set();
  #uploads = new Map();

  constructor(batches) {
    for (const batch of batches) this.#activeBatches.add(batch);
  }

  async isIdle(batch) {
    return this.#activeBatches.has(batch);
  }

  async lookup(batch, path) {
    return this.#uploads.get(batch)?.get(path) ?? null;
  }

  async upload(batch, path, bytes) {
    if (!(await this.isIdle(batch))) throw new Error("Batch has advanced");
    const receipt = { batch, path, size: bytes.length, digest: fingerprint(bytes) };
    const attachments = this.#uploads.get(batch) ?? new Map();
    attachments.set(path, receipt);
    this.#uploads.set(batch, attachments);
    return receipt;
  }
}
