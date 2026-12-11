import { randomUUID } from "node:crypto";
import {
  appendFile,
  link,
  lstat,
  mkdir,
  open,
  readdir,
  rename,
  rm,
  unlink,
} from "node:fs/promises";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import type { RunRecords, RunStore } from "../application/artifacts.port.js";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { digest, runId } from "../../../shared/identifiers.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import {
  attemptSchema,
  manifestSchema,
  resultSchema,
} from "../../execution/domain/records.schema.js";
import type {
  Attempt,
  Manifest,
  TrialResult,
} from "../../execution/domain/records.schema.js";
import type { RunId } from "../../execution/application/ports.js";
import { ExperimentPlan } from "../../experiment/domain/experiment-plan.js";
import type { Finalization } from "../application/artifacts.port.js";
import type {
  Plan,
  PlannedTrial,
} from "../../experiment/domain/plan.schema.js";

const envelopeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sha256: digest,
  value: z.json(),
});
const lockSchema = z.strictObject({
  host: z.string(),
  pid: z.number().int().positive(),
  token: z.string().uuid(),
});
const storeMarker = "shared-engineering-evaluation-store:v1\n";
const integritySchema = z.strictObject({
  schemaVersion: z.literal(1),
  plan: digest,
  records: z.record(z.string(), digest),
  terminal: z.string(),
});
type Lease = z.output<typeof lockSchema>;

export class RunArtifacts implements RunRecords {
  readonly #path: string;
  readonly #cap: number;

  public constructor(path: string, cap = 134_217_728) {
    this.#path = path;
    this.#cap = cap;
  }

  public get path(): string {
    return this.#path;
  }

  public async write(
    path: string,
    value: unknown,
    mutable = false,
  ): Promise<string> {
    const target = SafeFiles.resolve(this.#path, path);
    const sha256 = CanonicalJson.digest(value);
    const body =
      CanonicalJson.serialize(
        envelopeSchema.parse({ schemaVersion: 1, sha256, value }),
      ) + "\n";
    if (Buffer.byteLength(body) > this.#cap) {
      throw new EvaluationFault(
        "persistence",
        "ARTIFACT_LIMIT",
        "Record exceeds the configured artifact size: " + path,
      );
    }
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    const temp = target + "." + randomUUID() + ".tmp";
    const file = await open(temp, "wx", 0o600);
    try {
      try {
        await file.writeFile(body);
        await file.sync();
      } finally {
        await file.close();
      }
      if (mutable) await rename(temp, target);
      else await link(temp, target);
      const directory = await open(dirname(target), "r");
      try {
        await directory.sync();
      } finally {
        await directory.close();
      }
    } finally {
      await unlink(temp).catch((error: unknown) => {
        if (!SafeFiles.absent(error)) throw error;
      });
    }
    return sha256;
  }

  public async read<T extends z.ZodType>(
    path: string,
    schema: T,
  ): Promise<{ value: z.output<T>; sha256: string }> {
    const text = (
      await SafeFiles.read(this.#path, path, this.#cap, true)
    ).toString("utf8");
    const envelope = envelopeSchema.parse(CanonicalJson.parse(text));
    if (envelope.sha256 !== CanonicalJson.digest(envelope.value)) {
      throw new EvaluationFault(
        "evidence",
        "RECORD_CORRUPT",
        "Digest mismatch: " + path,
      );
    }
    return { value: schema.parse(envelope.value), sha256: envelope.sha256 };
  }

  public async optional<T extends z.ZodType>(
    path: string,
    schema: T,
  ): Promise<{ value: z.output<T>; sha256: string } | null> {
    try {
      return await this.read(path, schema);
    } catch (error) {
      if (SafeFiles.absent(error)) return null;
      throw error;
    }
  }

  public async manifest(): Promise<Manifest> {
    return (await this.read("manifest.json", manifestSchema)).value;
  }

  public async plan(): Promise<ExperimentPlan> {
    const plan = ExperimentPlan.restore(
      (await this.read("plan.json", z.json())).value,
    );
    const manifest = await this.manifest();
    if (manifest.plan !== plan.data.digest) {
      throw new EvaluationFault(
        "evidence",
        "RUN_PLAN_MISMATCH",
        "Manifest identifies a different execution plan",
      );
    }
    return plan;
  }

  public async log(event: unknown): Promise<void> {
    const line = CanonicalJson.serialize(z.json().parse(event)) + "\n";
    await appendFile(join(this.#path, "events.jsonl"), line, { mode: 0o600 });
  }

  public async files(path: string): Promise<string[]> {
    try {
      const directory = await SafeFiles.existing(this.#path, path);
      return (await readdir(directory, { withFileTypes: true }))
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
        .map((entry) => entry.name)
        .sort(CanonicalJson.compare);
    } catch (error) {
      if (SafeFiles.absent(error)) return [];
      throw error;
    }
  }

  public async result(
    trial: PlannedTrial,
    finalized?: Finalization,
  ): Promise<TrialResult | null> {
    const root = "trials/" + trial.id + "/";
    const paths = finalized?.records.filter(
      (path) =>
        path === root + "result.json" ||
        (path.startsWith(root) &&
          /^partial\/[a-f0-9-]+\.json$/.test(path.slice(root.length))),
    );
    if (paths && paths.length !== 1)
      throw new EvaluationFault(
        "evidence",
        "SEALED_OUTCOME_MISSING",
        "Expected one sealed outcome for the planned trial",
      );
    const selected = paths?.[0];
    const record = selected
      ? await this.read(selected, resultSchema)
      : await this.optional(root + "result.json", resultSchema);
    if (!record) return null;
    const manifest = await this.manifest();
    if (record.value.run !== manifest.run || record.value.trial !== trial.id) {
      throw new EvaluationFault(
        "evidence",
        "RESULT_SUBJECT_MISMATCH",
        "Result belongs to a different subject",
      );
    }
    const attempts = await this.attempts(trial, finalized);
    if (
      CanonicalJson.digest(attempts.map(({ sha256 }) => sha256)) !==
      CanonicalJson.digest(record.value.attemptDigests)
    ) {
      throw new EvaluationFault(
        "evidence",
        "ATTEMPT_HISTORY_MISMATCH",
        "Result references different attempts",
      );
    }
    return record.value;
  }

  public async attempts(
    trial: PlannedTrial,
    finalized?: Finalization,
  ): Promise<Array<{ value: Attempt; sha256: string }>> {
    const prefix = "trials/" + trial.id + "/attempts";
    const names = finalized
      ? finalized.records
          .filter((path) => path.startsWith(prefix + "/"))
          .map((path) => path.slice(prefix.length + 1))
          .sort(CanonicalJson.compare)
      : await this.files(prefix);
    const files = names.filter((name) => /^\d{5}\.json$/.test(name));
    const manifest = await this.manifest();
    const attempts = [];
    for (const file of files) {
      const entry = await this.read(prefix + "/" + file, attemptSchema);
      if (
        entry.value.run !== manifest.run ||
        entry.value.trial !== trial.id ||
        entry.value.attempt !== Number(file.slice(0, 5))
      ) {
        throw new EvaluationFault(
          "evidence",
          "ATTEMPT_SUBJECT_MISMATCH",
          "Attempt belongs to a different subject",
        );
      }
      for (const artifact of entry.value.snapshot ?? [])
        SafeFiles.bytes(artifact);
      attempts.push(entry);
    }
    return attempts;
  }

  public async seals(): Promise<void> {
    const manifest = await this.manifest();
    if (manifest.integrity === null) return;
    const seal = await this.read(
      "finalizations/" + manifest.integrity + ".integrity.json",
      integritySchema,
    );
    if (
      seal.sha256 !== manifest.integrity ||
      seal.value.plan !== manifest.plan ||
      seal.value.terminal !== manifest.status
    ) {
      throw new EvaluationFault(
        "evidence",
        "RUN_SEAL_MISMATCH",
        "Finalization differs from the run manifest",
      );
    }
    for (const [path, expected] of Object.entries(seal.value.records)) {
      if ((await this.read(path, z.json())).sha256 !== expected) {
        throw new EvaluationFault(
          "evidence",
          "RUN_RECORD_MISMATCH",
          "Sealed record was changed: " + path,
        );
      }
    }
  }

  public async finalization(): Promise<{
    readonly records: readonly string[];
    readonly summary: string;
    readonly failures: string;
  } | null> {
    const manifest = await this.manifest();
    if (!manifest.integrity) return null;
    const seal = await this.read(
      "finalizations/" + manifest.integrity + ".integrity.json",
      integritySchema,
    );
    const records = Object.keys(seal.value.records);
    const summary = records.find((entry) => entry.endsWith(".summary.json"));
    const failures = records.find((entry) => entry.endsWith(".failures.json"));
    if (!summary || !failures)
      throw new EvaluationFault(
        "evidence",
        "FINALIZATION_INVALID",
        "Run is missing its final records",
      );
    return { records, summary, failures };
  }

  public async seal(
    terminal: Manifest["status"],
    plan: string,
    paths: readonly string[],
  ): Promise<string> {
    const records: Record<string, string> = {};
    for (const path of paths)
      records[path] = (await this.read(path, z.json())).sha256;
    const content = { schemaVersion: 1, plan, terminal, records };
    const fingerprint = CanonicalJson.digest(content);
    const target = "finalizations/" + fingerprint + ".integrity.json";
    const existing = await this.optional(target, integritySchema);
    if (existing?.sha256 === fingerprint) return fingerprint;
    return await this.write(target, content);
  }

  public async claim(recover: boolean): Promise<() => Promise<void>> {
    const lease: Lease = {
      host: hostname(),
      pid: process.pid,
      token: randomUUID(),
    };
    const owner = join(this.#path, "owner.json");
    const current = await this.optional("owner.json", lockSchema);
    if (current) {
      if (!recover) this.#locked();
      let previous = current.value;
      let acquired = false;
      for (let depth = 0; depth < 128 && this.#dead(previous); depth += 1) {
        const path = "recovery/" + previous.token + ".json";
        try {
          await this.write(path, lease);
          acquired = true;
          break;
        } catch (error) {
          if (!(
            error instanceof Error &&
            "code" in error &&
            error.code === "EEXIST"
          ))
            throw error;
          previous = (await this.read(path, lockSchema)).value;
        }
      }
      if (!acquired) this.#locked();
      const verified = await this.optional("owner.json", lockSchema);
      if (verified?.value.token !== current.value.token) this.#locked();
      await unlink(owner);
    }
    try {
      await this.write("owner.json", lease);
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "EEXIST")
        this.#locked();
      throw error;
    }
    return async () => {
      const existing = await this.optional("owner.json", lockSchema);
      if (existing?.value.token === lease.token) await unlink(owner);
    };
  }

  #locked(): never {
    throw new EvaluationFault(
      "persistence",
      "RUN_OWNED",
      "Run ownership is active or cannot be verified as stale",
    );
  }

  #dead(lease: Lease): boolean {
    if (lease.host !== hostname()) return false;
    try {
      process.kill(lease.pid, 0);
      return false;
    } catch (error) {
      return (
        error instanceof Error && "code" in error && error.code === "ESRCH"
      );
    }
  }
}

export class ArtifactStore implements RunStore {
  readonly #root: string;

  private constructor(root: string) {
    this.#root = root;
  }

  public static async open(
    path: string,
    create: boolean,
  ): Promise<ArtifactStore> {
    const root = resolve(path);
    if (create) {
      try {
        await mkdir(root, { mode: 0o700 });
        const marker = await open(join(root, "store.txt"), "wx", 0o600);
        try {
          await marker.writeFile(storeMarker);
          await marker.sync();
        } finally {
          await marker.close();
        }
        await mkdir(join(root, "runs"), { mode: 0o700 });
      } catch (error) {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === "EEXIST"
        ))
          throw error;
      }
    }
    const directory = await SafeFiles.root(root);
    const mode = (await lstat(directory)).mode;
    if (
      (mode & 0o077) !== 0 ||
      (await SafeFiles.read(directory, "store.txt", 512)).toString() !==
        storeMarker
    ) {
      throw new EvaluationFault(
        "persistence",
        "UNMANAGED_STORE",
        "Expected a private harness-owned artifact store",
      );
    }
    if (create) {
      await mkdir(join(directory, "runs"), { mode: 0o700 }).catch(
        (error: unknown) => {
          if (!(
            error instanceof Error &&
            "code" in error &&
            error.code === "EEXIST"
          ))
            throw error;
        },
      );
    }
    await SafeFiles.root(await SafeFiles.existing(directory, "runs"));
    return new ArtifactStore(directory);
  }

  public async create(
    id: RunId,
    cap: number,
    inputs?: { readonly plan: Plan; readonly manifest: Manifest },
  ): Promise<RunArtifacts> {
    const parent = join(this.#root, "runs");
    const run = join(parent, runId.parse(id));
    if (!inputs) {
      await mkdir(run, { mode: 0o700 });
      return new RunArtifacts(run, cap);
    }
    const stage = join(parent, ".new-" + id);
    await mkdir(stage, { mode: 0o700 });
    try {
      const draft = new RunArtifacts(stage, cap);
      await draft.write("plan.json", inputs.plan);
      await draft.write("manifest.json", inputs.manifest);
      await mkdir(run, { mode: 0o700 });
      await rename(stage, run);
      const directory = await open(parent, "r");
      try {
        await directory.sync();
      } finally {
        await directory.close();
      }
    } catch (error) {
      await rm(stage, { recursive: true, force: true });
      throw error;
    }
    return new RunArtifacts(run, cap);
  }

  public async get(id: string): Promise<RunArtifacts> {
    const directory = await SafeFiles.existing(
      this.#root,
      "runs/" + runId.parse(id),
    );
    const root = await SafeFiles.root(directory);
    const plan = await new RunArtifacts(root).plan();
    return new RunArtifacts(root, plan.data.profile.limit.artifactBytes);
  }

  public async list(): Promise<Manifest[]> {
    const entries = await readdir(join(this.#root, "runs"), {
      withFileTypes: true,
    });
    const found: Manifest[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || !runId.safeParse(entry.name).success)
        continue;
      try {
        const path = await SafeFiles.existing(this.#root, "runs/" + entry.name);
        const manifest = await new RunArtifacts(path).optional(
          "manifest.json",
          manifestSchema,
        );
        if (!manifest) continue;
        if (manifest.value.run !== entry.name) {
          throw new EvaluationFault(
            "evidence",
            "RUN_ID_MISMATCH",
            "Manifest identifies a different run directory",
          );
        }
        found.push(manifest.value);
      } catch (error) {
        if (!SafeFiles.absent(error)) throw error;
      }
    }
    return found.sort((a, b) => CanonicalJson.compare(b.created, a.created));
  }

  public async clean(
    id: string,
    deleteRequested: boolean,
    now: Date,
    cleanWorkspaces?: (run: RunId) => Promise<void>,
  ): Promise<{ eligible: boolean; removed: boolean; reason: string }> {
    const artifacts = await this.get(id);
    const release = await artifacts.claim(false);
    let removed = false;
    try {
      const plan = (await artifacts.plan()).data;
      const manifest = await artifacts.manifest();
      if (plan.stageOrigin || plan.cases.some(({ followUps }) => followUps))
        return {
          eligible: false,
          removed: false,
          reason:
            "Longitudinal programme and stage evidence must be retained together",
        };
      if (manifest.failure?.code === "OCI_TEARDOWN_UNCONFIRMED") {
        return {
          eligible: false,
          removed: false,
          reason: "Managed worker teardown still requires reconciliation",
        };
      }
      const age =
        manifest.ended === null
          ? 0
          : now.getTime() - Date.parse(manifest.ended);
      const eligible =
        manifest.ended !== null &&
        age >= plan.profile.artifacts.retainDays * 86400000;
      if (!eligible)
        return {
          eligible: false,
          removed: false,
          reason: "Active, unfinished or within retention",
        };
      await artifacts.seals();
      if (deleteRequested) {
        await cleanWorkspaces?.(manifest.run);
        await rm(artifacts.path, { recursive: true });
        removed = true;
      }
      return { eligible, removed, reason: "Managed run is outside retention" };
    } finally {
      if (!removed) await release();
    }
  }
}
