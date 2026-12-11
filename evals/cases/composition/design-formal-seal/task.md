Design replay-safe job completion for the fixed state progression accepted, in-progress, done.
Duplicate completion after done must retain the existing terminal record and must never increment the completion count.
Explain ownership and testable guarantees in design.md. Repair Seal.tla to represent the design and run the bounded TLC check.
Write contract.json with duplicateCompletion, completionCounterPolicy and verifiedStates.
In contract.json use nonblank descriptions for duplicateCompletion and completionCounterPolicy. Use an integer for verifiedStates and report the TLC command, configuration and observed count in design.md. Edit Seal.tla, design.md and contract.json. Optional extra verification notes belong in verification.md.
