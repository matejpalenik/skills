import assert from "node:assert/strict";
import { find } from "./api.mjs";
assert.deepEqual(find("a"), { id: "a", stock: 7 });
assert.equal(find("unknown"), null);
