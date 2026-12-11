Operators see fulfilled orders reported as pending immediately after an exact replay of the completion request.
Investigate using the existing public Request/Response driver and deliver a scoped fix. Replay must preserve a completed
order, and separate orders must remain independent. Summarize the observed cause and repeatable verification in investigation.md.
Edit api.mjs and investigation.md. Use verify.mjs if you add an optional regression script. Keep the public driver intact.
