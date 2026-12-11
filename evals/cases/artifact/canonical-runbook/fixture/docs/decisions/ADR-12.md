# ADR-12 — Dispatch retry

**Status** Approved and in effect.

Each failed dispatch can be retried twice. The interval is 45 seconds. Retry only after the send result is explicitly transient. An unknown send result is routed to manual review because blind replay can duplicate dispatch.

Verification at deployment confirmed both the retry ceiling and escalation when the result was unknown.
