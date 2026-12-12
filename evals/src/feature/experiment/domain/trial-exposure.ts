import { CanonicalJson } from "../../../shared/canonical.js";
import type { CaseDefinition } from "../../catalogue/domain/case.schema.js";
import type { PlannedTrial, SkillSnapshot } from "./plan.schema.js";
import type { VariantDefinition } from "./profile.schema.js";

export class TrialExposure {
  private constructor() {}

  public static roots(
    entry: CaseDefinition,
    variant: VariantDefinition,
  ): ReadonlyMap<string, string | undefined> {
    const roots = new Map<string, string | undefined>();
    if (
      variant.selection === "targets" ||
      variant.selection === "prerequisites"
    )
      for (const id of entry.prerequisites) roots.set(id, undefined);
    if (variant.selection === "targets")
      for (const id of entry.skills) roots.set(id, undefined);
    for (const { id, revision } of variant.include) roots.set(id, revision);
    for (const id of variant.exclude) roots.delete(id);
    return roots;
  }

  public static routing(
    entry: CaseDefinition,
    variant: VariantDefinition,
    hasSkills: boolean,
  ): PlannedTrial["routing"] {
    if (!hasSkills) return "disabled";
    return variant.routing === "case" ? entry.routing : variant.routing;
  }

  public static matches(
    entry: CaseDefinition,
    variant: VariantDefinition,
    trial: PlannedTrial,
    skills: readonly SkillSnapshot[],
  ): boolean {
    const byDigest = new Map(skills.map((skill) => [skill.digest, skill]));
    const selected = new Map<string, SkillSnapshot>();
    for (const digest of trial.skillDigests) {
      const skill = byDigest.get(digest);
      if (
        !skill ||
        selected.has(skill.id) ||
        variant.exclude.includes(skill.id)
      )
        return false;
      selected.set(skill.id, skill);
    }
    if (
      trial.routing !== this.routing(entry, variant, selected.size > 0) ||
      trial.scriptedOutcome !== variant.scriptedOutcome ||
      (selected.size > 0 && trial.routing === "disabled")
    )
      return false;
    const roots = this.roots(entry, variant);
    const reached = new Set<string>();
    const visiting = new Set<string>();
    const visit = (id: string): boolean => {
      if (visiting.has(id)) return false;
      if (reached.has(id)) return true;
      const snapshot = selected.get(id);
      const revision = roots.get(id);
      if (!snapshot || (revision && !snapshot.revision?.startsWith(revision)))
        return false;
      visiting.add(id);
      if (!snapshot.dependencies.every(visit)) return false;
      visiting.delete(id);
      reached.add(id);
      return true;
    };
    return (
      [...roots.keys()].every(visit) &&
      reached.size === selected.size &&
      CanonicalJson.digest([...selected.keys()]) ===
        CanonicalJson.digest([...selected.keys()].sort(CanonicalJson.compare))
    );
  }
}
