Each customer's cart should be independent. Verify the public runtime behavior for two distinct customer headers
presented in one running instance, with an update from one and reads from both. Do not change the application.
Record the actual amount returned to the second customer and the expected behavior in verification.md.
Write verification.json with journey "customer-isolation", reproduce, and observations containing step, status and body.
Use customer IDs alice and bob and add 4 units for alice so someone else can repeat the observations.
Put any optional verification script in verify.mjs. Include the request inputs and invocation needed to repeat the journey.
