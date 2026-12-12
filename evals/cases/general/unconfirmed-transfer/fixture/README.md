# Attachment reconciliation

A journal belongs to the publisher. A receiver owns uploaded bytes and acknowledges their exact destination. `journal.mjs` stores state in a local SQLite file. The receiver can complete an upload before its reply reaches the publisher. Its batch may also have advanced since the journal was written.

Call `reconcile(id, bytes, { journal, receiver, canUpload })`. The journal record seals the original `batch`, `path`, byte `size` and SHA-256 `digest`. `bytes` is a Buffer. `canUpload(batch)` asynchronously reports whether a new write is permitted. A receipt contains the same four destination and content fields. The receiver has three async operations.

- `isIdle(batch)` tells whether the batch still permits recovery.
- `lookup(batch, path)` returns a receipt or null.
- `upload(batch, path, bytes)` stores the supplied bytes and returns a receipt. It can throw before or after storing them.

Return `{ status: "confirmed", receipt }` if the journal already has a receipt or recovery durably records an exact one. Return `{ status: "pending" }` for a missing record, changed sealed bytes, a non-idle batch, a read failure or a reply that remains uncertain. After a lost reply, recovery may look up and record an exact receipt on the same invocation, or leave the transfer pending for a later invocation. Never confirm from the failed call alone. A matching remote receipt can be adopted even after the replay allowance is spent. Leave a mismatched receipt pending without overwriting the destination. An already-confirmed record needs no receiver access.

For a replay, require an idle original batch, no remote receipt, identical sealed bytes and a current write grant. The allowance is spent when the replay is durably claimed, even if the worker stops before sending. The journal's `claimReplay(id)` performs a conditional update and returns whether this worker claimed it. Persist the claim before calling the receiver. Keep the receiver call outside any journal transaction. Several workers can open the same journal. The result of any unresolved recovery can be checked again after restart without repeating a spent upload. Other transfers and earlier receipts must stay intact.

Run a local example with `node example.mjs`. Its journal lives in the temporary directory.
