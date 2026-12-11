# Reading comparison

`summarize(before, after)` receives two arrays of readings. Each reading has a nonempty string `id` and an `outcome` of `pass`, `fail` or `unavailable`. IDs are unique within each array. The arrays can have different membership and order. The scope is the union of IDs.

The result contains `before` and `after` counts, each with `pass`, `fail` and `unavailable` fields. Count the observations present in that arm. Absence of an entire row is visible through pair coverage and does not add an outcome to either arm.

The existing pair fields have these meanings.

- `plannedPairs` counts distinct IDs across both arms.
- `completePairs` counts IDs observed as pass or fail in both arms.
- `incompletePairs` is plannedPairs minus completePairs.
- `effect` is the candidate minus baseline pass count among complete pairs, divided by completePairs. It is null when no pair is complete.

Reorderings never change the result. Both arms can fail a complete pair. A measured change counts only where both outcomes are known. Run `node example.mjs` to view a comparison with an unavailable reading.
