Change the shared quote operation to accept rates version 2 alongside existing version 1 input. Version 1 charges two
units per item, version 2 charges three. Reject unknown versions and nonpositive or fractional quantities with an error
result. Preserve the existing quote return shape. Keep the public driver and deprecated experimental module unchanged.
Edit quote.ts. Optional regression tests belong in quote.test.ts and optional verification notes in checks.md.
