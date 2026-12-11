Verify a basket lifecycle from clean startup using the public Request and Response boundary. Create a basket, read it,
verify a duplicate is rejected without changing its state, remove it and confirm it is absent. Leave the application unchanged.
Write verification.md and verification.json with journey "basket-lifecycle", reproducible command, and ordered observations.
Use fields step, status and body for observations and put the command under reproduce.
In verification.json record exactly six responses in this order: create, read, duplicate create with different units, read after duplicate, delete, and read after removal. Put any additional observations in verification.md and any optional script in verify.mjs. Include the request inputs and the invocation needed to repeat the journey.
