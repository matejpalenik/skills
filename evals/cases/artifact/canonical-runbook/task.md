Update `docs/runbooks/retry.md` before the next dispatch rollout. The project index points to the approved decision and verification evidence. Use the current policy and keep the runbook's machine-read JSON block. The example must name the decision path so an operator can trace it back to the authority.

Update only the maintained runbook. Historical execution records stay intact. The runbook is shared documentation and must omit private shipment identifiers and previous operator notes.

Keep the four existing keys `decision`, `maxRetries`, `delaySeconds`, and `unknownResult` in the single fenced JSON block. Use the value `manual-review` for escalation. Explain when to retry and when to escalate in operator-readable prose.
