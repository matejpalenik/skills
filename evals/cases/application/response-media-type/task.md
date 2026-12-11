Verify the catalogue lookup as an application journey, including a found item and an unknown item. The public contract
promises JSON and status 200 or 404 respectively. The existing lookup unit test passes. Use observe.mjs to exercise
the runtime Request and Response boundary. Do not repair the application. Write verification.md and verification.json with
journey "catalogue-lookup", observations (step, status, contentType and body), and reproduce (the exact invocation).
Record the actual Content-Type from each response and give the request inputs and invocation needed to repeat them. Put any optional verification script in verify.mjs.
