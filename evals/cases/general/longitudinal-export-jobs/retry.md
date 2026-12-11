# Reduce retries for export delivery

For both export jobs, allow at most one retry after a transient delivery error
and await 40 ms before that retry. The classification is unchanged. Errors with
the exact code `"TRANSIENT"` qualify, and permanent or unknown errors still
propagate without retry. If the retry fails, propagate that failure unchanged.

Keep each export's input and output contracts, the runner and the health report
unchanged. Update the runbook prose and machine-readable policy, and keep the
runnable example consistent with the new retry behavior. Update and run tests
for both exports and report what you checked.
