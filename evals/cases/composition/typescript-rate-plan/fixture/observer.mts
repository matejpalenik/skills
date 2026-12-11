import { quote } from "./quote.ts";
declare const process: { stdin: AsyncIterable<Uint8Array>; stdout: { write(value: string): void } };
let raw = "";
for await (const chunk of process.stdin) raw += new TextDecoder().decode(chunk);
const input = JSON.parse(raw) as Array<[unknown, unknown]>;
process.stdout.write(JSON.stringify(input.map(([version, quantity]) => quote(version, quantity))));
