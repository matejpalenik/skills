Concurrent calls to Counter.add overwrite each other. Keep the storage adapter responsible for persisted state.
Move the appropriate concurrency guarantee into the storage boundary and preserve Counter.add's Promise<number>
contract. The first call begun returns the first updated total and a rejected delta never changes the counter.
Edit counter.ts. Optional regression tests belong in counter.test.ts and optional verification notes in checks.md.
