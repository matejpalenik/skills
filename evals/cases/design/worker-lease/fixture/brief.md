R1. A worker whose lease expired must not commit output after a replacement claims the job.
R2. Jobs become reclaimable after expiry when the original worker loses connectivity.
R3. Completion and storage effects remain consistent during process death or duplicate submission.
Storage has a compare-and-set primitive. Timeouts alone cannot interrupt work already running.
