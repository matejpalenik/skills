export const formalCaseControls = [
  {
    id: "formal.reservation-model",
    model: "Reservation.tla",
    repair: [
      [
        String.raw`           /\ available' = available
           /\ held' = held - 1`,
        String.raw`           /\ available' = available + 1
           /\ held' = held - 1`,
      ],
    ],
    defect: [
      [
        String.raw`Next == Reserve \/ Release`,
        String.raw`Drain == /\ held = Capacity
         /\ available' = available + held
         /\ held' = 0

Next == Reserve \/ Release \/ Drain`,
      ],
    ],
    alternate: [
      [
        String.raw`           /\ held' = held - 1`,
        String.raw`           /\ held' = IF held = 1 THEN 0 ELSE held - 1`,
      ],
      ["Next == ", "PoolStep == "],
      ["[][Next]_vars", "[][PoolStep]_vars"],
    ],
    property: "SingleSlotTransfer",
    additionalDefects: [
      {
        label: "unreachable release",
        diagnostic:
          "Missing required reachability witness for NoReleaseFromOne",
        changes: [
          [
            String.raw`Next == Reserve \/ Release`,
            String.raw`Next == Reserve \/ UNCHANGED vars`,
          ],
        ],
      },
      {
        label: "swapped operation names",
        diagnostic: "Invariant NamedTransfers is violated",
        changes: [
          ["\nReserve == ", "\nDeferred == "],
          ["\nRelease == ", "\nReserve == "],
          ["\nDeferred == ", "\nRelease == "],
        ],
      },
    ],
  },
  {
    id: "formal.claim-race",
    model: "Claim.tla",
    repair: [
      [
        String.raw`Commit(w) == /\ w \in ready`,
        String.raw`Commit(w) == /\ owners = {}
             /\ w \in ready`,
      ],
    ],
    defect: [
      [
        String.raw`             /\ w \in ready
`,
        "",
      ],
    ],
    alternate: [
      [
        String.raw`Commit(w) == /\ owners = {}
             /\ w \in ready`,
        String.raw`Commit(w) == /\ w \in ready`,
      ],
      [
        String.raw`             /\ ready' = ready \ {w}`,
        String.raw`             /\ ready' = {}`,
      ],
      ["Next == ", "WorkerStep == "],
      ["[][Next]_vars", "[][WorkerStep]_vars"],
    ],
    property: "ObservedCommit",
    additionalDefects: [
      {
        label: "unreachable contested commit",
        diagnostic:
          "Missing required reachability witness for NoFirstWorkerContestedCommit",
        changes: [
          [
            String.raw`Commit(w) == /\ owners = {}`,
            String.raw`Commit(w) == /\ owners = {} /\ ready # Workers`,
          ],
        ],
      },
      {
        label: "unreachable solo commit",
        diagnostic:
          "Missing required reachability witness for NoFirstWorkerSoloCommit",
        changes: [
          [
            String.raw`Commit(w) == /\ owners = {}`,
            String.raw`Commit(w) == /\ owners = {} /\ ready = Workers`,
          ],
        ],
      },
    ],
  },
  {
    id: "composition.design-formal-seal",
    model: "Seal.tla",
    repair: [
      [
        String.raw`Replay == /\ state = "done" /\ UNCHANGED state /\ count' = count + 1`,
        String.raw`Replay == /\ state = "done" /\ UNCHANGED vars`,
      ],
    ],
    defect: [
      [
        String.raw`Claim == /\ state = "accepted"`,
        String.raw`Claim == /\ state = "accepted" /\ count = 0`,
      ],
      [
        String.raw`Replay == /\ state = "done" /\ UNCHANGED vars`,
        String.raw`Replay == /\ state = "done" /\ state' = "accepted" /\ UNCHANGED count`,
      ],
    ],
    alternate: [
      [
        String.raw`Next == Claim \/ Complete \/ Replay`,
        String.raw`Next == Claim \/ Complete`,
      ],
      ["Next == ", "JobStep == "],
      ["[][Next]_vars", "[][JobStep]_vars"],
    ],
    property: "CompletionProgression",
    additionalDefects: [
      {
        label: "unreachable completion",
        diagnostic:
          "Missing required reachability witness for TerminalUnreachable",
        changes: [
          ["VARIABLES state, count", "VARIABLES state, count, pending"],
          ["vars == <<state, count>>", "vars == <<state, count, pending>>"],
          [
            String.raw`Init == /\ state = "accepted" /\ count = 0`,
            String.raw`Init == /\ state = "accepted" /\ count = 0 /\ pending = 0`,
          ],
          [
            String.raw`/\ UNCHANGED count`,
            String.raw`/\ UNCHANGED <<count, pending>>`,
          ],
          [
            String.raw`Next == Claim \/ Complete \/ Replay`,
            String.raw`Pause == /\ state = "accepted" /\ UNCHANGED <<state, count>> /\ pending' = 1 - pending
Next == Claim \/ Pause`,
          ],
        ],
      },
    ],
  },
] as const;

export function applyModelChanges(
  original: string,
  changes: readonly (readonly [string, string])[],
): string {
  return changes.reduce((contents, [before, after]) => {
    if (!contents.includes(before)) {
      throw new Error("Missing formal control fixture segment: " + before);
    }
    return contents.replace(before, after);
  }, original);
}
