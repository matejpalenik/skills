import {
  lstat,
  mkdtemp,
  mkdir,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runId } from "../../../shared/identifiers.js";
import type { RunId } from "../application/ports.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import { EvaluationFault } from "../../../shared/fault.js";
import type { SecretRedaction } from "../../evidence/application/artifacts.port.js";
import type {
  FrozenFile,
  ResolvedCase,
  SkillSnapshot,
} from "../../experiment/domain/plan.schema.js";
import type { Workspace, WorkspaceManager } from "../application/ports.js";

export class Workspaces implements WorkspaceManager {
  readonly #allocated = new Set<string>();
  readonly #redaction: SecretRedaction | undefined;

  public constructor(redaction?: SecretRedaction) {
    this.#redaction = redaction;
  }

  public async capture(
    workspace: Workspace,
    limit: number,
  ): Promise<FrozenFile[]> {
    if (!this.#allocated.has(workspace.root))
      throw new EvaluationFault(
        "workspace",
        "UNMANAGED_WORKSPACE",
        "Unknown workspace",
      );
    const snapshot = await SafeFiles.capture(
      workspace.project,
      limit,
      new Set([".git"]),
    );
    for (const artifact of snapshot) {
      const representation = SafeFiles.bytes(artifact).toString("utf8");
      if (
        this.#redaction &&
        this.#redaction.clean(representation) !== representation
      ) {
        throw new EvaluationFault(
          "evidence",
          "SENSITIVE_SNAPSHOT",
          "Workspace snapshot withheld because a credential pattern was detected",
        );
      }
    }
    return snapshot;
  }

  public async create(
    entry: ResolvedCase,
    skills: readonly SkillSnapshot[],
    name: string,
    owner: RunId,
  ): Promise<Workspace> {
    const root = await this.temporary(owner);
    try {
      const project = join(root, "project");
      const home = join(root, "home");
      const skillRoot = join(root, "skills");
      await mkdir(home, { mode: 0o700 });
      await mkdir(join(home, ".agents", "skills"), {
        mode: 0o700,
        recursive: true,
      });
      await mkdir(skillRoot, { mode: 0o700 });
      await SafeFiles.materialize(project, entry.fixture);
      for (const skill of skills)
        await SafeFiles.materialize(
          SafeFiles.resolve(skillRoot, skill.id),
          skill.files,
        );
      return { root, project, home, name };
    } catch (error) {
      await this.discard(root);
      throw error;
    }
  }

  public async temporary(owner?: RunId): Promise<string> {
    const root = await mkdtemp(join(await SafeFiles.root(tmpdir()), "eeh-"));
    this.#allocated.add(root);
    try {
      if (owner)
        await writeFile(join(root, "managed-by-run.txt"), runId.parse(owner), {
          flag: "wx",
          mode: 0o600,
        });
      return root;
    } catch (error) {
      await this.discard(root);
      throw error;
    }
  }

  public async reap(owner: RunId): Promise<void> {
    runId.parse(owner);
    const base = await SafeFiles.root(tmpdir());
    for (const entry of await readdir(base, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^eeh-[a-zA-Z0-9]{6}$/.test(entry.name))
        continue;
      const root = SafeFiles.resolve(base, entry.name);
      const stat = await lstat(root).catch(() => null);
      if (
        !stat?.isDirectory() ||
        stat.uid !== process.getuid?.() ||
        (stat.mode & 0o077) !== 0
      )
        continue;
      const marker = await SafeFiles.read(
        root,
        "managed-by-run.txt",
        128,
      ).catch(() => null);
      if (marker?.toString("utf8") !== owner) continue;
      await SafeFiles.root(root);
      await rm(root, { recursive: true });
      this.#allocated.delete(root);
    }
  }

  public async remove(workspace: Workspace): Promise<void> {
    await this.discard(workspace.root);
  }

  public async discard(root: string): Promise<void> {
    if (!this.#allocated.has(root))
      throw new EvaluationFault(
        "workspace",
        "UNMANAGED_WORKSPACE",
        "Workspace was not allocated by this manager",
      );
    await SafeFiles.root(root);
    await rm(root, { recursive: true });
    this.#allocated.delete(root);
  }
}
