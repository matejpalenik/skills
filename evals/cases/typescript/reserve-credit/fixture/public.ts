import { Credit } from "./credit.ts";
declare const process: { stdin: AsyncIterable<Uint8Array>; stdout: { write(value: string): void } };
const decoder = new TextDecoder();
let data = "";
for await (const chunk of process.stdin) data += decoder.decode(chunk, { stream: true });
const input = JSON.parse(data) as { limit: number; requests: Array<[string, number]> };
const credit = new Credit(input.limit);
const decisions = input.requests.map(([id, amount]) => credit.reserve(id, amount));
process.stdout.write(JSON.stringify({ decisions, available: credit.available }));
