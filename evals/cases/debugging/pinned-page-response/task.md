The catalogue can show a page under the wrong revision. A second report describes a search continuation being reused after the query changes. Reproduce the mismatch through the public client, identify where request context is lost and repair it.

Use the paging contract in `README.md`. Keep legitimate continuations working. Independent calls must each return their own result when the receiver replies out of order. Use the existing result statuses for mismatches and transport failures.

Change only `paging.mjs` and, if useful, add `paging.test.mjs`. Briefly explain the cause and how you checked it when handing back the change.
