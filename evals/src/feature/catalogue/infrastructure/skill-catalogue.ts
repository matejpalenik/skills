import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { parseDocument } from "yaml";
import { z } from "zod";
import { CanonicalJson } from "../../../shared/canonical.js";
import { EvaluationFault } from "../../../shared/fault.js";
import { relativePath, skillId } from "../../../shared/identifiers.js";
import { SafeFiles } from "../../../shared/safe-files.js";
import { skillSchema } from "../../experiment/domain/plan.schema.js";
import type {
  FrozenFile,
  SkillSnapshot,
} from "../../experiment/domain/plan.schema.js";

const runGit = promisify(execFile);
const manifestSchema = z.object({
  name: skillId,
  description: z.string().trim().min(1),
  dependencies: z.array(skillId).default([]),
  metadata: z.object({ responsibility: z.string().optional() }).optional(),
});

export class SkillCatalogue {
  readonly #repository: string;
  readonly #roots: readonly string[];

  public constructor(repository: string, roots: readonly string[]) {
    this.#repository = repository;
    this.#roots = roots;
  }

  public async discover(): Promise<readonly SkillSnapshot[]> {
    const revision = await this.#git(["rev-parse", "HEAD"]).then(
      (value) => value.trim(),
      () => null,
    );
    const results: SkillSnapshot[] = [];
    for (const rootName of this.#roots) {
      const root = await SafeFiles.existing(this.#repository, rootName);
      for (const path of await this.#skillDirectories(root, rootName)) {
        const directory = await SafeFiles.existing(this.#repository, path);
        const files = await SafeFiles.capture(
          directory,
          8_388_608,
          new Set([".DS_Store"]),
        );
        const dirty =
          revision !== null &&
          (
            await this.#git([
              "status",
              "--porcelain=v1",
              "--untracked-files=all",
              "--",
              path,
            ])
          ).length > 0;
        results.push(this.#snapshot(path, files, revision, dirty));
      }
    }
    const ids = new Set(results.map((skill) => skill.id));
    if (ids.size !== results.length || results.length === 0) {
      throw new EvaluationFault(
        "configuration",
        "SKILL_CATALOGUE_INVALID",
        "Expected a non-empty catalogue with unique skill names",
      );
    }
    for (const skill of results) {
      if (
        new Set(skill.dependencies).size !== skill.dependencies.length ||
        skill.dependencies.some((id) => !ids.has(id))
      ) {
        throw new EvaluationFault(
          "configuration",
          "SKILL_DEPENDENCY_INVALID",
          "Invalid skill dependencies: " + skill.id,
        );
      }
    }
    return results;
  }

  async #skillDirectories(directory: string, path: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    if (entries.some((entry) => entry.name === "SKILL.md")) return [path];

    const discovered: string[] = [];
    for (const entry of entries.sort((a, b) =>
      CanonicalJson.compare(a.name, b.name),
    )) {
      if (entry.name.startsWith(".")) continue;
      if (entry.isSymbolicLink())
        throw new EvaluationFault(
          "configuration",
          "SKILL_LINK",
          "Skill discovery cannot follow symbolic links",
        );
      if (!entry.isDirectory()) continue;
      const childPath = relativePath.parse(path + "/" + entry.name);
      discovered.push(
        ...(await this.#skillDirectories(
          join(directory, entry.name),
          childPath,
        )),
      );
    }
    return discovered;
  }

  public async revision(
    current: SkillSnapshot,
    selector: string,
  ): Promise<SkillSnapshot> {
    const revision = (
      await this.#git(["rev-parse", "--verify", selector + "^{commit}"])
    ).trim();
    const prefix = current.manifest.slice(0, -"/SKILL.md".length);
    const listing = await this.#git([
      "ls-tree",
      "-r",
      "-z",
      revision,
      "--",
      prefix,
    ]);
    const files: FrozenFile[] = [];
    let remaining = 8_388_608;
    for (const record of listing.split("\0").filter(Boolean)) {
      const match = /^(100644|100755) blob ([a-f0-9]+)\t(.+)$/.exec(record);
      const path = match?.[3];
      const blob = match?.[2];
      if (!path || !blob || !path.startsWith(prefix + "/")) {
        throw new EvaluationFault(
          "configuration",
          "GIT_SKILL_ENTRY_UNSAFE",
          "Revision contains an unsupported skill resource",
        );
      }
      const result = await runGit("git", ["cat-file", "blob", blob], {
        cwd: this.#repository,
        encoding: "buffer",
        maxBuffer: Math.max(remaining, 1),
      });
      remaining -= result.stdout.length;
      if (remaining < 0)
        throw new EvaluationFault(
          "configuration",
          "SKILL_SIZE",
          "Skill bundle exceeds limit",
        );
      files.push(
        SafeFiles.file(
          path.slice(prefix.length + 1),
          result.stdout,
          match[1] === "100755",
        ),
      );
    }
    const snapshot = this.#snapshot(prefix, files, revision, false);
    if (snapshot.id !== current.id)
      throw new EvaluationFault(
        "configuration",
        "REVISION_SKILL_ID",
        "Skill identity changed at the selected revision",
      );
    return snapshot;
  }

  #snapshot(
    path: string,
    files: FrozenFile[],
    revision: string | null,
    dirty: boolean,
  ): SkillSnapshot {
    const skillFile = files.find((file) => file.path === "SKILL.md");
    if (!skillFile)
      throw new EvaluationFault(
        "configuration",
        "SKILL_MANIFEST_MISSING",
        "Missing skill manifest: " + path,
      );
    const raw = SafeFiles.bytes(skillFile).toString("utf8");
    const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw)?.[1];
    if (!header)
      throw new EvaluationFault(
        "configuration",
        "SKILL_MANIFEST_INVALID",
        "Missing YAML frontmatter: " + path,
      );
    const document = parseDocument(header, { uniqueKeys: true });
    if (document.errors.length)
      throw new EvaluationFault(
        "configuration",
        "SKILL_MANIFEST_INVALID",
        "Invalid YAML frontmatter: " + path,
      );
    const metadata = manifestSchema.parse(document.toJS({ maxAliasCount: 0 }));
    const requirements = new Map<string, string>();
    for (const file of files.filter(
      (entry) =>
        entry.path === "SKILL.md" || entry.path.startsWith("references/"),
    )) {
      if (!file.path.endsWith(".md")) continue;
      for (const line of SafeFiles.bytes(file)
        .toString("utf8")
        .split(/\r?\n/)) {
        const heading = /^#{2,5} ([A-Z]+-\d+) — /.exec(line)?.[1];
        const section = /^## ([^#]+)$/.exec(line)?.[1];
        if (heading) {
          if (requirements.has(heading))
            throw new EvaluationFault(
              "configuration",
              "DUPLICATE_REQUIREMENT",
              "Duplicate requirement: " + heading,
            );
          requirements.set(heading, file.path);
        } else if (section) {
          const slug = section
            .toLowerCase()
            .replace(/[^a-z0-9 ]/g, "")
            .trim()
            .replace(/\s+/g, "-");
          if (slug) requirements.set(file.path + "#" + slug, file.path);
        }
      }
    }
    const sorted = files.sort((a, b) => CanonicalJson.compare(a.path, b.path));
    return skillSchema.parse({
      schemaVersion: 1,
      id: metadata.name,
      name: /^# (.+)$/m.exec(raw)?.[1] ?? metadata.name,
      description: metadata.description,
      responsibility: metadata.metadata?.responsibility ?? metadata.description,
      dependencies: metadata.dependencies,
      manifest: relativePath.parse(path + "/SKILL.md"),
      revision,
      dirty,
      digest: CanonicalJson.digest(
        sorted.map(({ path, sha256, executable }) => ({
          path,
          sha256,
          executable,
        })),
      ),
      files: sorted,
      requirements: Object.fromEntries(requirements),
    });
  }

  async #git(args: readonly string[]): Promise<string> {
    const result = await runGit("git", args, {
      cwd: this.#repository,
      maxBuffer: 8_388_608,
    });
    return result.stdout;
  }
}
