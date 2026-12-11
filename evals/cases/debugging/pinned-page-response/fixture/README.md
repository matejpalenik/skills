# Pinned catalogue pages

`createPageClient(transport)` returns a client with `read({ revision, query, limit, cursor })`. Each call concerns one pinned revision and exact query. The limit is a positive integer. An omitted or null cursor starts a new reading. A continuation has `{ revision, query, token }` from a previous successful result. Its token is an opaque nonempty string.

The client calls its injected transport as `transport({ revision, query, limit, after })`. The transport returns `{ revision, query, entries, next }`, where `entries` is an ordered array of paths and `next` is an opaque string or null. A successful response echoes the requested revision and query. Any mismatch means the response cannot be used for that request.

The public result is one of these shapes.

- `{ status: "ready", revision, query, entries, cursor }` when the response matches. Build the next cursor from the matching context and returned token, or use null on the last page. Preserve entry order.
- `{ status: "cursor-mismatch" }` when a supplied cursor has the wrong context or an invalid token. Do not call the transport for this request.
- `{ status: "response-mismatch" }` when the transport serves a different revision or query.
- `{ status: "unavailable" }` when the transport rejects.

Calls can overlap. Every caller receives its own result, even if requests finish in reverse order. A failed call does not invalidate a valid continuation from another call. Run `node example.mjs` to see the reported revision mismatch.
