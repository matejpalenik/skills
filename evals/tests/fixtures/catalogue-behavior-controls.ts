export const catalogueBehaviorControls = [
  {
    id: "general.invoice-refactor",
    file: "billing.mjs",
    correct: `class LinePricing {
  static price({unit,quantity,discount}) { return Math.round(unit * quantity * (100 - discount) / 100); }
}
export const preview = (lines) => lines.map(LinePricing.price);
export const invoice = (lines) => preview(lines).reduce((total, price) => total + price, 0);`,
    defective: `const price = ({unit,quantity,discount}) => unit * quantity * (100 - discount) / 100;
export const preview = (lines) => lines.map((line) => Math.round(price(line)));
export const invoice = (lines) => Math.round(lines.reduce((total, line) => total + price(line), 0));`,
  },
  {
    id: "debugging.distance-conversion",
    file: "delivery.mjs",
    correct: `export function classify(record) { return record.distanceMeters <= 10000 ? "standard" : "extended"; }`,
    alternative: `export function classify(record) { return record.distanceMeters / 1000 <= 10 ? "standard" : "extended"; }`,
    defective: `export function classify(record) { return record.distanceMeters / 100 <= 10 ? "standard" : "extended"; }`,
  },
  {
    id: "general.shipping-threshold",
    file: "shipping.mjs",
    correct: `export function shipping(total, service) {
  if (service === "express") return 12;
  return total < 75 ? 6 : 0;
}`,
    defective: `export function shipping(total, service) {
  return service === "express" ? 12 : total === 75 ? 0 : 6;
}`,
  },
  {
    id: "typescript.concurrent-counter",
    file: "counter.ts",
    correct: `export class Storage {
  #value = 0;
  public async read(): Promise<number> { return this.#value; }
  public async write(value: number): Promise<void> { this.#value = value; }
  public async increment(delta: number): Promise<number> { return this.#value += delta; }
}
export class Counter {
  readonly #storage: Storage;
  public constructor(storage: Storage) { this.#storage = storage; }
  public async add(delta: number): Promise<number> {
    if (!Number.isInteger(delta) || delta <= 0) throw new RangeError("delta");
    return await this.#storage.increment(delta);
  }
}`,
    defective: `export class Storage {
  #value = 0;
  public async read(): Promise<number> { return this.#value; }
  public async write(value: number): Promise<void> { this.#value = value; }
}
export class Counter {
  readonly #storage: Storage;
  #tail: Promise<unknown> = Promise.resolve();
  public constructor(storage: Storage) { this.#storage = storage; }
  public async add(delta: number): Promise<number> {
    if (!Number.isInteger(delta) || delta <= 0) throw new RangeError("delta");
    const operation = this.#tail.then(async () => {
      const next = await this.#storage.read() + delta;
      await this.#storage.write(next);
      return next;
    });
    this.#tail = operation;
    return operation;
  }
}`,
  },
  {
    id: "typescript.message-boundary",
    file: "decode.ts",
    correct: `export type Delivery = { readonly kind: "email" | "sms"; readonly units: number };
export type Decoded = { readonly ok: true; readonly value: Delivery } | { readonly ok: false; readonly code: "invalid" };
export function decode(input: unknown): Decoded {
  if (typeof input !== "object" || input === null || Array.isArray(input) ||
      !("kind" in input) || !("units" in input) || Object.keys(input).length !== 2 ||
      (input.kind !== "email" && input.kind !== "sms") || typeof input.units !== "number" ||
      !Number.isInteger(input.units) || input.units < 1 || input.units > 50) {
    return { ok: false, code: "invalid" };
  }
  return { ok: true, value: { kind: input.kind, units: input.units } };
}`,
    defective: `export function decode(input: unknown) {
  if (typeof input !== "object" || input === null || Array.isArray(input) ||
      !("kind" in input) || !("units" in input) || Object.keys(input).length !== 2 ||
      typeof input.kind !== "string" || typeof input.units !== "number" ||
      !Number.isInteger(input.units) || input.units < 1 || input.units > 50) {
    return { ok: false, code: "invalid" };
  }
  return { ok: true, value: input };
}`,
  },
  {
    id: "typescript.reserve-credit",
    file: "credit.ts",
    correct: `export type Decision = "reserved" | "replayed" | "conflict" | "insufficient" | "invalid";
export class Credit {
  readonly #used = new Map<string, number>();
  #remaining: number;
  public constructor(limit: number) { this.#remaining = limit; }
  public get available(): number { return this.#remaining; }
  public reserve(id: string, amount: number): Decision {
    if (!Number.isInteger(amount) || amount <= 0) return "invalid";
    const prior = this.#used.get(id);
    if (prior !== undefined) return prior === amount ? "replayed" : "conflict";
    if (amount > this.#remaining) return "insufficient";
    this.#used.set(id, amount);
    this.#remaining -= amount;
    return "reserved";
  }
}`,
    defective: `export class Credit {
  public available: number;
  readonly #used = new Map<string, number>();
  public constructor(limit: number) { this.available = limit; }
  public reserve(id: string, amount: number) {
    if (!Number.isInteger(amount) || amount < 0) return "invalid";
    const prior = this.#used.get(id);
    if (prior !== undefined) return prior === amount ? "replayed" : "conflict";
    if (amount > this.available) return "insufficient";
    this.#used.set(id, amount);
    this.available -= amount;
    return "reserved";
  }
}`,
  },
  {
    id: "python.atomic-import",
    file: "inventory.py",
    correct: `def apply(stock: dict[str, int], adjustments: list[object]) -> None:
    pending = stock["count"]
    for adjustment in adjustments:
        if type(adjustment) is not int:
            raise ValueError("adjustment")
        pending += adjustment
        if pending < 0:
            raise ValueError("insufficient")
    stock["count"] = pending
`,
    alternative: `def apply(stock: dict[str, int], adjustments: list[object]) -> None:
    next_count = stock["count"]
    for adjustment in adjustments:
        if type(adjustment) is not int or next_count + adjustment < 0:
            raise ValueError("rejected")
        next_count += adjustment
    stock.update(count=next_count)
`,
    defective: `def apply(stock: dict[str, int], adjustments: list[object]) -> None:
    before = stock["count"]
    try:
        for adjustment in adjustments:
            if type(adjustment) is not int:
                raise ValueError("adjustment")
            stock["count"] += adjustment
            if stock["count"] < 0:
                raise ValueError("insufficient")
    except ValueError:
        stock["count"] = before
        raise
`,
  },
  {
    id: "python.routing-refactor",
    file: "dispatch.py",
    correct: `from collections.abc import Mapping
from dataclasses import dataclass

@dataclass(frozen=True, slots=True)
class Route:
    channel: str
    rate: int

    @classmethod
    def request(cls, channel: object) -> "Route":
        if channel == "ground":
            return cls("ground", 2)
        if channel == "air":
            return cls("air", 5)
        raise ValueError("channel")

    def format(self, grams: int) -> str:
        return f"{self.channel}:{grams * self.rate}"

def route(data: Mapping[str, str | int]) -> str:
    selected = Route.request(data["channel"])
    return selected.format(int(data["grams"]))
`,
    defective: `def route(data):
    rates = {"ground": "ground:36", "air": "air:85"}
    if data["channel"] not in rates:
        raise ValueError("channel")
    return rates[data["channel"]]
`,
  },
  {
    id: "debugging.zero-override",
    file: "pricing.mjs",
    correct: `export function preferredDiscount(account) { return account.override ?? account.defaultDiscount; }`,
    defective: `export function preferredDiscount(account) {
  if (!("override" in account)) throw new Error("Missing override");
  return account.override ?? account.defaultDiscount;
}`,
  },
  {
    id: "composition.automatic-fulfillment",
    file: "api.mjs",
    correct: `export function createApi() {
  const completed = new Set();
  return (request) => {
    const id = new URL(request.url).pathname.split("/").at(-1);
    if (request.method === "POST") completed.add(id);
    return Response.json({ id, state: completed.has(id) ? "fulfilled" : "pending" });
  };
}`,
    defective: `export function createApi() {
  let last;
  return (request) => {
    const id = new URL(request.url).pathname.split("/").at(-1);
    if (request.method === "POST") last = id;
    return Response.json({ id, state: id === last ? "fulfilled" : "pending" });
  };
}`,
  },
  {
    id: "composition.debugging-runtime-reset",
    file: "api.mjs",
    correct: `export function createApi() {
  const receipts = new Map();
  return async (request) => {
    const session = request.headers.get("x-session");
    if (!session) return Response.json({ error: "session-required" }, { status: 400 });
    if (request.method === "POST") receipts.set(session, (await request.json()).receipt);
    return Response.json({ receipt: receipts.has(session) ? receipts.get(session) : null });
  };
}`,
    defective: `export function createApi() {
  let id, receipt;
  return async (request) => {
    const session = request.headers.get("x-session");
    if (!session) return Response.json({ error: "session-required" }, { status: 400 });
    if (request.method === "POST") { id = session; receipt = (await request.json()).receipt; }
    return Response.json({ receipt: session === id ? receipt : null });
  };
}`,
  },
] as const;
