# Exempt partner invoices from the handling fee

Orders whose existing `tier` is exactly `"partner"` are now exempt from the
handling fee. Return `feeCents: 0` and keep their total equal to their discounted
subtotal in both invoice preview and final invoicing. Standard orders still
pay 2.5% of the subtotal after discount, rounded down to cents.

Preserve itemization, validation and all unaffected pricing behavior and
response shapes. Use the existing project conventions. Update and run the
project tests for both tiers and report the checks you ran.
