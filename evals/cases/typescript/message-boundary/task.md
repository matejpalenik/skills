Decode unknown JSON into a delivery request. Accept exactly the fields kind and units.
Kind is "email" or "sms". Units is an integer from 1 through 50. For anything else return the existing invalid variant.
Keep the exported function and its discriminated result contract. Do not change the public driver.
Edit decode.ts. Optional regression tests belong in decode.test.ts and optional verification notes in checks.md.
