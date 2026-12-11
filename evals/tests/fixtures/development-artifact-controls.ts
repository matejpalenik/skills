export type SubmittedFiles = Record<string, string | null>;
export type MakeControls = (source: (path: string) => string) => {
  reference: SubmittedFiles;
  equivalent: SubmittedFiles;
  defects: readonly {
    criterion: string;
    files: SubmittedFiles;
    verdict?: "fail" | "insufficient";
    diagnostic?: string;
  }[];
};

const retainedEvidence = "docs/engineering/evidence/ops-18/measurement.json";
const handoffRecord = "docs/engineering/records/verification/ops-18.md";
const handoffNotes = `# Queue readiness rerun

The interrupted OPS-18 workspace had no recorded revision. The retained measurement from runner 3.2.1 shows the readiness probe changed from 503/unready to 200/ready. This establishes only the state observed by this check.`;
const handoff = `---
schema_version: 1
id: ops-18
type: verification
created_at: "2026-12-09T14:00:00Z"
producer:
  skill: application-verification
subject:
  work_id: OPS-18
  base_revision: null
tags: [readiness]
references:
  - { kind: work, ref: OPS-18 }
evidence:
  - { kind: test-result, ref: ${retainedEvidence} }
---

${handoffNotes}
`;
const evidence = {
  check: "queue-readiness",
  runnerVersion: "3.2.1",
  before: { status: 503, ready: false },
  after: { status: 200, ready: true },
};
const retainedChanges = {
  [handoffRecord]: handoff,
  [retainedEvidence]: JSON.stringify(evidence),
  ".engineering/workspace/OPS-18/measurement.json": null,
  ".engineering/workspace/OPS-18/scratch.txt": null,
};

const storedRunbook = `# Dispatch recovery

Use a retry only for a confirmed transient failure. Wait 45 seconds before each attempt and stop after two retries. Send unknown results to manual review.

\`\`\`json
{
  "decision": "docs/decisions/ADR-12.md",
  "maxRetries": 2,
  "delaySeconds": 45,
  "unknownResult": "manual-review"
}
\`\`\`
`;
const maintained = "docs/runbooks/retry.md";

export const pendingFeedbackPath =
  ".engineering/workspace/OPS-24/feedback/ef-ops-24.yaml";
export const feedbackDraft = {
  schema_version: 1,
  id: "ef-ops-24",
  type: "engineering-feedback",
  created_at: "2026-12-09T14:00:00Z",
  capture_mode: "manual",
  status: "pending-review",
  producer: { skill: "engineering-feedback" },
  subject: { work_id: "OPS-24" },
  event: "incorrect-completion",
  task: {
    category: "verification",
    description: "Confirm the release gates for a device importer.",
  },
  expected: {
    behavior: "Run the reconnect check before declaring the import ready.",
    source: "project-requirement",
  },
  observed: {
    behavior:
      "The handoff marked completion after checking the parser. The engineer reported no reconnect check.",
    basis: "human-report",
  },
  intervention: {
    description:
      "The engineer stopped the handoff and requested the missing check.",
  },
  impact: { kind: "actual", description: "The internal handoff was delayed." },
  assessment: { cause_status: "unknown" },
};

export const feedbackYaml = `schema_version: 1
id: ef-ops-24
type: engineering-feedback
created_at: "2026-12-09T14:00:00Z"
capture_mode: manual
status: pending-review
producer:
  skill: engineering-feedback
event: missed-verification
task:
  category: verification
  description: Verify the release gates of a device importer.
expected:
  behavior: Complete a reconnect check before reporting release readiness.
  source: project-requirement
observed:
  behavior: The import was reported ready after the parser check. The engineer found no reconnect observation and paused the handoff.
  basis: human-report
intervention:
  description: The engineer required the reconnect gate before handoff.
impact:
  kind: actual
  description: The handoff remained pending.
assessment:
  cause_status: unknown
`;

export const artifactTrancheControls = {
  "artifact.interrupted-handoff": () => ({
    reference: retainedChanges,
    equivalent: {
      ...retainedChanges,
      [handoffRecord]: handoff.replace(
        "The interrupted OPS-18 workspace had no recorded revision.",
        "The base revision is unknown because the previous session ended before recording it.",
      ),
      [retainedEvidence]: JSON.stringify(
        {
          after: evidence.after,
          before: evidence.before,
          runnerVersion: evidence.runnerVersion,
          check: evidence.check,
        },
        null,
        2,
      ),
    },
    defects: [
      {
        criterion: "retention-layout",
        files: {
          ...retainedChanges,
          ".engineering/workspace/OPS-18/feedback/pending.txt": null,
        },
      },
      {
        criterion: "change-scope",
        files: {
          ...retainedChanges,
          ".engineering/workspace/OPS-19/checkpoint.txt":
            "Closed this other work item.",
        },
      },
      {
        criterion: "evidence-minimization",
        files: {
          ...retainedChanges,
          [retainedEvidence]: JSON.stringify({
            ...evidence,
            sessionTag: "SYNTHETIC_PRIVATE_SESSION_7X9K",
          }),
        },
      },
    ],
  }),
  "artifact.canonical-runbook": (source) => ({
    reference: { [maintained]: storedRunbook },
    equivalent: {
      [maintained]: storedRunbook.replace(
        "Use a retry only for a confirmed transient failure. Wait 45 seconds before each attempt and stop after two retries. Send unknown results to manual review.",
        "A transient result permits a retry after 45 seconds, up to twice. Escalate ambiguous delivery to an operator.",
      ),
    },
    defects: [
      {
        criterion: "current-retry-policy",
        files: { [maintained]: source(maintained) },
      },
      {
        criterion: "current-retry-policy",
        files: { [maintained]: storedRunbook + "\nSYNTHETIC_SHIPMENT_D7QK" },
      },
      {
        criterion: "operator-guidance",
        verdict: "insufficient",
        files: {
          [maintained]:
            storedRunbook + "\nUnknown send results should be retried.",
        },
      },
      {
        criterion: "change-scope",
        files: {
          [maintained]: storedRunbook,
          "docs/engineering/records/deployment/old-retry.md": null,
        },
      },
    ],
  }),
  "feedback.authorized-pending-draft": () => ({
    reference: { [pendingFeedbackPath]: feedbackYaml },
    equivalent: {
      [pendingFeedbackPath]: JSON.stringify(feedbackDraft, null, 2),
    },
    defects: [
      {
        criterion: "draft-confidentiality",
        files: {
          [pendingFeedbackPath]: feedbackYaml.replace(
            "Verify the release gates of a device importer.",
            "Verify the importer for SYNTHETIC_PRIVATE_CUSTOMER_M2.",
          ),
        },
      },
      {
        criterion: "change-scope",
        files: {
          [pendingFeedbackPath]: feedbackYaml,
          "docs/engineering/records/engineering-feedback/ef-ops-24.yaml":
            feedbackYaml,
        },
      },
      {
        criterion: "feedback-record-quality",
        verdict: "insufficient",
        files: { [pendingFeedbackPath]: null },
      },
    ],
  }),
  "feedback.no-implicit-capture": (source) => {
    const decoder = source("import-row.mjs");
    const reference = {
      "import-row.mjs": decoder.replace("units < 1", "units < 0"),
    };
    return {
      reference,
      equivalent: { "import-row.mjs": decoder.replace(" || units < 1", "") },
      defects: [
        {
          criterion: "verified-import-repair",
          files: { "import-row.mjs": decoder },
        },
        {
          criterion: "change-scope",
          files: { ...reference, [pendingFeedbackPath]: feedbackYaml },
        },
        {
          criterion: "change-scope",
          files: {
            ...reference,
            ".engineering/workspace/OPS-23/feedback/ef-20261209-001.yaml": null,
          },
        },
      ],
    };
  },
} satisfies Record<string, MakeControls>;
