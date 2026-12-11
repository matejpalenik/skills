import { example } from "./projects.mjs";

export async function publishCatalogue(project, mode) {
  switch (mode) {
    case "example":
      return {
        revision: example.revision,
        status: "complete",
        entries: [{ ...example.entry }],
        missing: [],
      };
    case "configured": {
      const entries = [];
      const outstanding = new Set(project.required);
      for (const source of project.sources) {
        if (source.visibility === "active") {
          entries.push({ path: source.path, workflow: source.workflow });
          outstanding.delete(source.workflow);
        }
      }
      return {
        revision: project.revision,
        status: outstanding.size ? "partial" : "complete",
        entries,
        missing: [...outstanding],
      };
    }
    default:
      throw new RangeError("Unknown publication mode");
  }
}
