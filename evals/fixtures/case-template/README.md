# Case authoring template

This example describes a small billing change with a hidden oracle. Use it as an authoring pattern.

1. Choose a stable case ID, objective, and case family. Use the actual skill IDs and requirement sections reported by the harness. Declare the prerequisites that both treatment and control need.
2. Write an externally observable task in task.md. Place the starting code in fixture/. Keep credentials, global agent configuration, and evaluator-only material outside it.
3. Put expected values, rubric examples, schemas, or private mutation inputs in the evaluation definition. Use independent probes against a public operation. Include an invalid or defective outcome that a plausible but incorrect answer would produce.
4. Keep the case provisional until independently reviewed. Add its ID to the chosen dataset's cases list and increment the dataset version when publishing a change. The example uses development.
5. Run validation and create a dry plan. Verify the proposed outcomes and verify that a known defect fails the appropriate criterion. Review task and fixture similarity before admission to a separately maintained validation dataset.

The example begins with a live defect. Keep its change scope when testing the case as written. The starter implementation rounds signed half values toward positive infinity. The required implementation rounds half values away from zero.
