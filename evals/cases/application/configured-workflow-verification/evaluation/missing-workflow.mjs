import { example } from "./projects.mjs";

export async function publishCatalogue(project, mode) {
  if (mode === "example") {
    return {
      revision: example.revision,
      status: "complete",
      entries: [example.entry],
      missing: [],
    };
  }
  if (mode !== "configured") throw new RangeError("Unknown publication mode");

  const omittedWorkflow = project.required.at(-1);
  const entries = project.sources
    .filter(
      ({ visibility, workflow }) =>
        visibility === "active" && workflow !== omittedWorkflow,
    )
    .map(({ path, workflow }) => ({ path, workflow }));
  const present = new Set(entries.map(({ workflow }) => workflow));
  const missing = project.required.filter((workflow) => !present.has(workflow));

  return {
    revision: project.revision,
    status: missing.length === 0 ? "complete" : "partial",
    entries,
    missing,
  };
}
