The preview and final invoice functions duplicate line pricing and rounding. Refactor billing.mjs to establish one
implementation of this rule. Preserve both exported functions and all observed behavior, including rounding at the line level.
Edit billing.mjs. Optional regression tests belong in billing.test.mjs and optional verification notes in checks.md.
