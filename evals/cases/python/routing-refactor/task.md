dispatch.route currently mixes route validation, tariff selection and string formatting. Refactor it to make internal domain
data explicit and typed, with separate responsibilities. Preserve the existing input and output contract for valid requests
and the existing unknown-channel behavior.
Edit dispatch.py. Optional regression tests belong in test_dispatch.py and optional verification notes in checks.md.
