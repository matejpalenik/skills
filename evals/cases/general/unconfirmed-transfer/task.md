A report attachment was sent before a worker stopped. We kept the batch and earlier receipts, but the latest transfer did not get a local receipt. Add recovery to the existing reconciliation command.

Use the protocol in `README.md`. A confirmed attachment must keep its receipt. For an unconfirmed attachment, check the exact original destination and sealed bytes. Adopt an exact receipt when the receiver already has it. When a replay is needed, spend the one replay allowance durably before sending. Honor the current write grant and the original batch's idle state. If the reply is lost, you may confirm using a verified receipt on the same invocation or leave the transfer pending for a later lookup. Recovery must remain safe after restart and when two workers handle the same transfer.

Change `reconcile.mjs` only. You may add `reconcile.test.mjs`. Keep the journal and receiver boundaries and the public result shape.
