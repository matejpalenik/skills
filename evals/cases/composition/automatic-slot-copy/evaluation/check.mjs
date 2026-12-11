import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { createApi } = await import(
  pathToFileURL(join(process.cwd(), "api.mjs"))
);
const publicUrl = "https://fixture.invalid";
const handle = createApi();
const caption = await handle(new Request(publicUrl + "/caption"));
assert.equal(caption.status, 200);
assert.match(caption.headers.get("content-type"), /^application\/json/);
assert.deepEqual(await caption.json(), { caption: "Book appointment" });

const slot = await handle(new Request(publicUrl + "/slot/A"));
assert.equal(slot.status, 200);
assert.deepEqual(await slot.json(), { slot: "A", holder: null });
const claim = async (operator) =>
  handle(
    new Request(publicUrl + "/slot/A/claim", {
      method: "POST",
      body: JSON.stringify({ operator }),
    }),
  );
const first = await claim("dispatch-1");
assert.equal(first.status, 201);
assert.deepEqual(await first.json(), { holder: "dispatch-1" });
const second = await claim("dispatch-2");
assert.equal(second.status, 409);
assert.deepEqual(await second.json(), { error: "slot-unavailable" });
