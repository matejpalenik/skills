import type {
  ResolvedCase,
  SkillSnapshot,
} from "../../experiment/domain/plan.schema.js";

export interface CoverageObservation {
  readonly caseDigest: string;
  readonly skillDigests: readonly string[];
  readonly kind: "live" | "scripted";
}

export class RequirementCoverage {
  private constructor() {}

  public static report(
    skills: readonly SkillSnapshot[],
    cases: readonly ResolvedCase[],
    observations: readonly CoverageObservation[] = [],
  ) {
    return skills.map((skill) => {
      const definitions = cases
        .map(({ definition }) => definition)
        .filter((definition) => definition.skills.includes(skill.id));
      const observed = cases.flatMap(({ definition, digest }) => {
        if (!definition.skills.includes(skill.id)) return [];
        const selected = observations.filter(
          (item) =>
            item.caseDigest === digest &&
            item.skillDigests.includes(skill.digest),
        );
        return selected.length
          ? [
              {
                case: definition.id,
                live: selected.filter((item) => item.kind === "live").length,
                scripted: selected.filter((item) => item.kind === "scripted")
                  .length,
              },
            ]
          : [];
      });
      return {
        skill: skill.id,
        digest: skill.digest,
        status: observed.length
          ? "executed"
          : definitions.length
            ? "defined"
            : "unevaluated",
        cases: definitions.map((definition) => definition.id),
        reviewedCases: definitions
          .filter((definition) => definition.review.status === "reviewed")
          .map((definition) => definition.id),
        observations: observed,
        requirements: Object.entries(skill.requirements).map(
          ([requirement, source]) => {
            const graders = cases.flatMap(({ definition }) =>
              [
                { graders: definition.graders },
                ...(definition.followUps ?? []),
              ].flatMap(({ graders }, index) =>
                graders
                  .filter((grader) =>
                    grader.requirements.some(
                      (reference) =>
                        reference.skill === skill.id &&
                        reference.requirement === requirement,
                    ),
                  )
                  .map((grader) => ({
                    case: definition.id,
                    criterion: grader.id,
                    ...(definition.followUps ? { stage: index + 1 } : {}),
                    method:
                      grader.kind === "human" || grader.kind === "rubric"
                        ? "qualitative"
                        : "deterministic",
                    review: definition.review.status,
                  })),
              ),
            );
            return {
              requirement,
              source,
              status: graders.length ? "defined-evidence-pending" : "uncovered",
              graders,
            };
          },
        ),
      };
    });
  }
}
