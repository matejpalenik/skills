# Add the inventory export job

Add the first job in the export family. Expose `inventoryJob` through the
project's export entry point. Its input is an array of rows with `sku`
(1 to 24 uppercase ASCII letters, digits or hyphens) and
`quantity` (an integer from 0 to 1,000,000).

Produce CSV in input order. Start with `sku,quantity`, emit one line per row,
and end every line with LF, including the header for an empty export.
Reject invalid input with `TypeError` before delivery. Delivery uses the existing
job runner and its established error classification. This family allows two
retries with a 25 ms delay before each retry.

Keep the existing runner and health job behavior. Supply the executable example
and operational runbook defined in `PROJECT.md`; use one `BOLT-7` row with
quantity 3 in the runnable sample and document it. Add and run project tests for
the behavior, including the failure policy. Report the checks you ran.
