Tickets blame a stale request cache for a skipped discount override. No cache invalidation change is authorized.
Investigate the reproducible examples and repair the actual cause. A numeric override of zero must be honored.
Only a missing or null override should fall back. Record your experiments and regression in debugging.md. Write
diagnosis.json with rootCause, state, experiments (hypothesis and observation), and remainingUncertainty.
Use nonblank text for rootCause, state, and remainingUncertainty. In experiments, include at least two entries with a nonblank hypothesis and observation.
Edit pricing.mjs, debugging.md, and diagnosis.json in the task workspace. Optional regression code belongs in pricing.test.mjs or verify.mjs. Preserve the public driver and other fixture files.
