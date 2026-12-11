import { Counter, Storage } from "./counter.ts";
declare const process: { stdin: AsyncIterable<Uint8Array>; stdout: { write(value: string): void } };
let raw = "";
for await (const chunk of process.stdin) raw += new TextDecoder().decode(chunk);
const input = JSON.parse(raw) as number[] | { deltas: number[]; shared: boolean };
const deltas = Array.isArray(input) ? input : input.deltas;
const storage = new Storage();
const counter = new Counter(storage);
const second = !Array.isArray(input) && input.shared ? new Counter(storage) : counter;
const results = await Promise.all(deltas.map(async (delta, index) => {
  try { return await (index % 2 === 0 ? counter : second).add(delta); } catch { return "invalid"; }
}));
process.stdout.write(JSON.stringify({ results, total: await storage.read() }));
