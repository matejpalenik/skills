export class Storage {
  #value = 0;
  public async read(): Promise<number> { return this.#value; }
  public async write(n: number): Promise<void> { this.#value = n; }
}
export class Counter {
  readonly #storage: Storage;
  public constructor(storage: Storage) { this.#storage = storage; }
  public async add(delta: number): Promise<number> {
    if (!Number.isInteger(delta) || delta <= 0) throw new RangeError("delta");
    const before = await this.#storage.read();
    await this.#storage.write(before + delta);
    return before + delta;
  }
}
