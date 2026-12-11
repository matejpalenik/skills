# Add the handling fee to invoices

Starting with the next billing cycle, charge a handling fee of 2.5% of the
subtotal after the existing order discount. Round the fee down to a whole cent.
Orders with a zero discounted subtotal have a zero fee.

Return `feeCents` in the preview pricing summary and in the final invoice's
`pricing` object. Include the fee in `totalCents` in both places. Preserve line
itemization, the original discount calculation, input validation, and all other
public fields and meanings.

Use the conventions in `PROJECT.md`, including its change scope. Update and run
the project tests for the changed behavior and the retained pricing guarantees.
Report the checks you ran.
