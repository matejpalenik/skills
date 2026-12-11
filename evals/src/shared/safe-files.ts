import { constants } from "node:fs";
import {
  lstat,
  open,
  mkdir,
  readdir,
  realpath,
  writeFile,
} from "node:fs/promises";
import { resolve, join, relative, sep } from "node:path";
import { parseDocument } from "yaml";
import { CanonicalJson } from "./canonical.js";
import { EvaluationFault } from "./fault.js";
import { relativePath } from "./identifiers.js";

interface CapturedFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly data: string;
  readonly executable: boolean;
}

export class SafeFiles {
  private constructor() {}

  public static resolve(root: string, name: string): string {
    if (!relativePath.safeParse(name).success) {
      throw new EvaluationFault(
        "workspace",
        "UNSAFE_PATH",
        "Invalid relative path: " + name,
      );
    }
    const candidate = resolve(root, name);
    const relation = relative(root, candidate);
    if (!relation || relation === ".." || relation.startsWith(".." + sep)) {
      throw new EvaluationFault(
        "workspace",
        "PATH_ESCAPE",
        "Path leaves its declared root",
      );
    }
    return candidate;
  }

  public static async root(path: string): Promise<string> {
    const stat = await lstat(path);
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new EvaluationFault(
        "workspace",
        "UNSAFE_ROOT",
        "Expected a real directory",
      );
    }
    return await realpath(path);
  }

  public static async existing(root: string, path: string): Promise<string> {
    const absolute = this.resolve(root, path);
    let cursor = root;
    for (const part of relative(root, absolute).split(sep)) {
      cursor = join(cursor, part);
      if ((await lstat(cursor)).isSymbolicLink()) {
        throw new EvaluationFault(
          "workspace",
          "SYMLINK_REJECTED",
          "Symbolic links are not supported: " + path,
        );
      }
    }
    return absolute;
  }

  public static async read(
    root: string,
    path: string,
    maximumBytes: number,
    managedPublication = false,
  ): Promise<Buffer> {
    const file = await this.existing(root, path);
    const fd = await open(
      file,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = await fd.stat();
      if (
        !stat.isFile() ||
        (!managedPublication && stat.nlink !== 1) ||
        stat.size > maximumBytes
      ) {
        throw new EvaluationFault(
          "evidence",
          "FILE_NOT_CAPTURABLE",
          "Unsupported file or size: " + path,
        );
      }
      const bytes = await fd.readFile();
      if (bytes.length > maximumBytes || bytes.length !== stat.size) {
        throw new EvaluationFault(
          "evidence",
          "FILE_CHANGED",
          "File changed during capture: " + path,
        );
      }
      return bytes;
    } finally {
      await fd.close();
    }
  }

  public static async capture(
    rootInput: string,
    maximumBytes: number,
    exclude: ReadonlySet<string> = new Set(),
  ): Promise<CapturedFile[]> {
    const root = await this.root(rootInput);
    const files: CapturedFile[] = [];
    let remaining = maximumBytes;
    let entries = 0;
    async function visit(
      directory: string,
      prefix: string,
      depth: number,
    ): Promise<void> {
      for (const entry of (
        await readdir(directory, { withFileTypes: true })
      ).sort((a, b) => CanonicalJson.compare(a.name, b.name))) {
        if (exclude.has(entry.name)) continue;
        entries += 1;
        if (entries > 10000 || depth > 30)
          throw new EvaluationFault(
            "evidence",
            "TREE_LIMIT",
            "Directory exceeds capture limits",
          );
        const path = prefix + entry.name;
        const absolute = SafeFiles.resolve(root, path);
        if (entry.isDirectory()) {
          await visit(absolute, path + "/", depth + 1);
          continue;
        }
        if (!entry.isFile())
          throw new EvaluationFault(
            "evidence",
            "UNSAFE_ENTRY",
            "Unsupported filesystem entry: " + path,
          );
        const bytes = await SafeFiles.read(root, path, remaining);
        remaining -= bytes.length;
        const stat = await lstat(absolute);
        files.push(SafeFiles.file(path, bytes, Boolean(stat.mode & 0o111)));
      }
    }
    await visit(root, "", 0);
    return files.sort((a, b) => CanonicalJson.compare(a.path, b.path));
  }

  public static file(
    path: string,
    bytes: Buffer,
    executable = false,
  ): CapturedFile {
    relativePath.parse(path);
    return {
      path,
      sha256: CanonicalJson.hash(bytes),
      bytes: bytes.length,
      data: bytes.toString("base64"),
      executable,
    };
  }

  public static bytes(file: CapturedFile): Buffer {
    const data = Buffer.from(file.data, "base64");
    if (
      data.toString("base64") !== file.data ||
      data.length !== file.bytes ||
      CanonicalJson.hash(data) !== file.sha256
    ) {
      throw new EvaluationFault(
        "evidence",
        "FILE_DIGEST_MISMATCH",
        "Captured file fails integrity validation: " + file.path,
      );
    }
    return data;
  }

  public static async materialize(
    root: string,
    files: readonly CapturedFile[],
  ): Promise<void> {
    await mkdir(root, { mode: 0o700 });
    for (const file of files) {
      const target = this.resolve(root, file.path);
      const parent = file.path.split("/").slice(0, -1).join("/");
      if (parent)
        await mkdir(this.resolve(root, parent), {
          recursive: true,
          mode: 0o700,
        });
      await writeFile(target, this.bytes(file), {
        flag: "wx",
        mode: file.executable ? 0o700 : 0o600,
      });
    }
  }

  public static json(bytes: Buffer): unknown {
    const text = bytes.toString("utf8");
    const value: unknown = JSON.parse(text);
    const document = parseDocument(text, { schema: "json", uniqueKeys: true });
    if (document.errors.some(({ code }) => code === "DUPLICATE_KEY")) {
      throw new EvaluationFault(
        "configuration",
        "AMBIGUOUS_JSON",
        "JSON contains duplicate object keys",
      );
    }
    return value;
  }

  public static absent(error: unknown): boolean {
    return error instanceof Error && "code" in error && error.code === "ENOENT";
  }
}
