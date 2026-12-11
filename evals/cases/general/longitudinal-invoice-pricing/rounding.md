# Round the handling fee to the nearest cent

Change the handling fee for standard orders to round to the nearest whole cent.
Exactly half a cent rounds up. Retain the 2.5% rate on the subtotal after
discount. Only the fee rounding changes. The discount still rounds down and
partner orders still have a zero fee.

Apply the change to both public pricing consumers and preserve their other
fields, itemization, and validation. Update and run the project tests, including
half-cent boundaries, and report the checks you ran. Follow the existing
project conventions.
