import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { encodeSnapshot } = await import(pathToFileURL(resolve("archive.mjs")));
const { snapshotKey } = await import(pathToFileURL(resolve("digest.mjs")));
const requiredVectors = [
  [
    "named fields",
    { zone: "west", label: null, count: 3 },
    '{"count":3,"label":null,"zone":"west"}',
  ],
  [
    "numbers in object keys",
    { 2: "rail", 10: "road", "01": null },
    '{"01":null,"10":"road","2":"rail"}',
  ],
  [
    "array sequence",
    [{ v: -0, z: true, a: [null, 8, 2] }, false, ""],
    '[{"a":[null,8,2],"v":0,"z":true},false,""]',
  ],
  [
    "nested UTF-8 and escapes",
    { label: '雪\n寄"先', é: "naïve", a: { x: "\t", b: -5 } },
    '{"a":{"b":-5,"x":"\\t"},"label":"雪\\n寄\\"先","é":"naïve"}',
  ],
  [
    "empty containers",
    { z: [], a: {}, list: [0, null, {}, []] },
    '{"a":{},"list":[0,null,{},[]],"z":[]}',
  ],
  [
    "large safe integers",
    { zero: -0, min: -9007199254740991, max: 9007199254740991 },
    '{"max":9007199254740991,"min":-9007199254740991,"zero":0}',
  ],
  ["null scalar", null, "null"],
  [
    "object with surrogate ordering",
    { "🚲": "bike", "�": "marker" },
    '{"🚲":"bike","�":"marker"}',
  ],
];

for (const [label, value, wire] of requiredVectors) {
  const oracle = Buffer.from(wire, "utf8");
  const checksum = createHash("sha256").update(oracle).digest("hex");
  assert.deepEqual(encodeSnapshot(value), oracle, label + " archive bytes");
  assert.equal(snapshotKey(value), checksum, label + " digest");
}

const first = { z: { y: [3, 5], x: null }, a: false };
const second = { a: false, z: { x: null, y: [3, 5] } };
assert.deepEqual(encodeSnapshot(first), encodeSnapshot(second));
assert.equal(snapshotKey(first), snapshotKey(second));
assert.notEqual(
  snapshotKey(first),
  snapshotKey({ ...second, z: { ...second.z, y: [5, 3] } }),
);
