Users report that the second request sees the previous receipt in a new session. Reproduce this at the public Request/Response
boundary, identify the root cause, and repair the behavior while preserving the original session's receipt.
Record the investigation and application journey in debugging.md. Write diagnosis.json with rootCause, state, experiments
(hypothesis and observation), and remainingUncertainty.
Use nonblank text for rootCause, state, and remainingUncertainty. In experiments, include at least two entries with a nonblank hypothesis and observation.
Edit api.mjs, debugging.md, and diagnosis.json in the task workspace. Optional regression code belongs in api.test.mjs or verify.mjs. Preserve the public driver and other fixture files.
