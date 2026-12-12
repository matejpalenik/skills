import { createPublicKey, verify } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { digest } from "../../../shared/identifiers.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import { RunArtifacts } from "../../evidence/infrastructure/artifact-store.js";
import type { Plan } from "../../experiment/domain/plan.schema.js";
import type { SemanticPolicy } from "../../experiment/domain/semantic-policy.schema.js";
import { SemanticQualification } from "./semantic-qualification.js";

const window = {
  validFrom: z.iso.datetime(),
  expires: z.iso.datetime(),
  revoked: z.boolean(),
};
const snapshots = z.tuple([
  z.string().min(1),
  z.string().min(1),
  z.string().min(1),
]);
const signedIndex = z.strictObject({
  authorization: z.strictObject({
    version: z.literal(1),
    expires: z.iso.datetime(),
    calibrations: z.array(
      z.strictObject({ ...window, calibration: digest, snapshots }),
    ),
    policies: z.array(
      z.strictObject({
        ...window,
        policy: digest,
        report: digest,
        referenceSet: digest,
        snapshots,
      }),
    ),
  }),
  signature: z.string().min(1),
});

export class SemanticAuthorization {
  readonly #directory: string | undefined;
  readonly #trustKey: string | undefined;

  public constructor(
    directory: string | undefined,
    trustKey: string | undefined,
  ) {
    this.#directory = directory;
    this.#trustKey = trustKey;
  }

  public async calibration(calibration: string) {
    const { root, authorization } = await this.#index();
    const matches = authorization.calibrations.filter(
      (entry) => entry.calibration === calibration,
    );
    const approved = matches.length === 1 ? matches[0] : undefined;
    if (!approved || !SemanticAuthorization.#current(approved))
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_CALIBRATION_NOT_AUTHORIZED",
        "The frozen calibration has no current independent dispatch authorization",
      );
    const directory = SafeFiles.resolve(root, "campaigns/" + calibration);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await SafeFiles.existing(root, "campaigns/" + calibration);
    return {
      snapshots: approved.snapshots,
      journal: new RunArtifacts(directory),
    };
  }

  public async policy(plan: Plan, policy: SemanticPolicy): Promise<void> {
    const { root, authorization } = await this.#index();
    const policyDigest = CanonicalJson.digest(policy);
    const matching = authorization.policies.filter(
      (entry) => entry.policy === policyDigest,
    );
    const approved = matching.length === 1 ? matching[0] : undefined;
    if (!approved || !SemanticAuthorization.#current(approved))
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_POLICY_NOT_AUTHORIZED",
        "The exact policy has no current independent release approval",
      );
    try {
      const report = CanonicalJson.parse(
        (
          await SafeFiles.read(
            root,
            "reports/" + approved.report + ".json",
            134217728,
          )
        ).toString("utf8"),
      );
      if (CanonicalJson.digest(report) !== approved.report)
        throw new Error("Report digest mismatch");
      SemanticQualification.verify(
        plan,
        policy,
        report,
        approved.referenceSet,
        approved.snapshots,
      );
    } catch {
      throw new EvaluationFault(
        "evidence",
        "SEMANTIC_QUALIFICATION_EVIDENCE_INVALID",
        "The approved qualification evidence is missing, changed or cannot reproduce the policy",
      );
    }
  }

  async #index() {
    if (!this.#directory || !isAbsolute(this.#directory) || !this.#trustKey)
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_AUTHORITY_REQUIRED",
        "Live semantic work requires an evaluator-controlled approval directory and independent trust key",
      );
    try {
      const root = await SafeFiles.root(this.#directory);
      const { authorization, signature } = signedIndex.parse(
        CanonicalJson.parse(
          (await SafeFiles.read(root, "authorization.json", 1048576)).toString(
            "utf8",
          ),
        ),
      );
      const key = createPublicKey({
        key: Buffer.from(this.#trustKey, "base64"),
        format: "der",
        type: "spki",
      });
      if (
        key.asymmetricKeyType !== "ed25519" ||
        !verify(
          null,
          Buffer.from(CanonicalJson.serialize(authorization)),
          key,
          Buffer.from(signature, "base64"),
        ) ||
        Date.parse(authorization.expires) <= Date.now()
      )
        throw new Error("Approval signature or validity is invalid");
      return { root, authorization };
    } catch {
      throw new EvaluationFault(
        "configuration",
        "SEMANTIC_AUTHORITY_INVALID",
        "The independent semantic approval index is missing, invalid or expired",
      );
    }
  }

  static #current(entry: {
    revoked: boolean;
    validFrom: string;
    expires: string;
  }): boolean {
    const now = Date.now();
    return (
      !entry.revoked &&
      Date.parse(entry.validFrom) <= now &&
      now < Date.parse(entry.expires)
    );
  }
}
