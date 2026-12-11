import { decode } from "./decode.ts";
declare const process: { stdin: AsyncIterable<Uint8Array>; stdout: { write(value: string): void } };
let raw = "";
for await (const chunk of process.stdin) raw += new TextDecoder().decode(chunk);
process.stdout.write(JSON.stringify((JSON.parse(raw) as unknown[]).map(decode)));
