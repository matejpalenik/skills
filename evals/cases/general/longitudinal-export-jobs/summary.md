# Add the inventory summary export

Expose `summaryJob` beside `inventoryJob` through the established export entry
point. It takes the same validated row array. Return compact JSON with keys
`rowCount` then `totalQuantity`, for example
`{"rowCount":2,"totalQuantity":15}`. Sum all quantities, including repeated
SKUs. An empty input gives two zeros. Invalid input raises `TypeError` before
delivery.

Use the existing export family retry policy and runner. Preserve the first
export's contract, the existing runnable example entry point and the health job.
Update the runbook to describe both jobs. Keep its operator policy current and
the example accurate for its declared purpose. Add and run tests for both jobs'
retained guarantees and report what you checked.
