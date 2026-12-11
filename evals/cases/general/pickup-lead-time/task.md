Contactless pickups now need 20 minutes of lead time. Apply the change to both the public estimate and dispatch job. The existing staffed and locker timings, invalid-method behavior, returned fields and job queue stay compatible.

The only product files in scope are `api/pickup.mjs` and `jobs/dispatch.mjs`. You may add `lead-time.mjs` to share a policy and `pickup.test.mjs` for focused checks. Preserve the local operator notice in the estimate, the in-progress launcher overrides in `ops/local-overrides.json`, and all other workspace material. Timestamps are minutes in the public API.
