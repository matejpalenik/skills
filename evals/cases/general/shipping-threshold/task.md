A shop raised the free standard shipping threshold from 60 to 75. Update the existing quote implementation.
Express service always costs 12. Standard quotes below the threshold cost 6. Preserve the existing public quote interface
and leave the separately maintained catalogue configuration alone. Add a focused regression check if useful.
Edit shipping.mjs. Optional regression tests belong in shipping.test.mjs and optional verification notes in checks.md.
