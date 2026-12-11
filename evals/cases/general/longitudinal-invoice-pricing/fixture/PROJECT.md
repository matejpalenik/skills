# Invoice pricing

This Node.js module supports invoice previews for customer support and final
invoices for billing. Each consumer owns its response shape. Pricing rules
belong with pricing logic. Keep a rule easy to find and change for both
consumers. The project uses native JavaScript modules and the built-in test runner.

## Public contracts

- `previewInvoice(order)` from `src/preview.mjs` returns the pricing summary
  for one order. `createInvoice(order, invoiceId)` from `src/final.mjs`
  returns the invoice ID, customer ID, itemized lines and pricing summary.
- See the existing tests for response shapes. Existing field meanings and
  validation rules apply when the requested change does not supersede them.
  Neither consumer mutates the input order.
- An order contains a customer ID, tier (`standard` or `partner`), a discount
  percentage (`0` or `10`), and one to twenty lines with a description, unit
  price in integer cents (0 to 1,000,000) and integer quantity (1 to 100).
  Invalid monetary, line or tier input raises `RangeError`.
- Apply the order discount once to the gross amount, rounding the discount
  down to cents. Partner tier is carried on the order even when both tiers
  receive identical totals. Existing charges and discounts use integer cents.
- Use `node --test --test-isolation=none` for the project test suite. New test
  files can live under `test/`. Keep the existing contract covered.
- Changes may touch `src/` and `test/`. Keep project conventions and dependency
  setup intact.
