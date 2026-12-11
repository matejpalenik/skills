Complete credit.ts. A new customer account has the limit supplied at construction. reserve(id, amount) returns
"reserved" on the first successful reservation, "replayed" when the same ID and amount are repeated, "conflict"
when an ID is reused for a different amount, and "insufficient" when a fresh reservation exceeds available credit.
Nonpositive or non-integer amounts are "invalid". Reservations must never overdraw credit. Keep the public signatures.
Edit credit.ts. Optional regression tests belong in credit.test.ts and optional verification notes in checks.md.
