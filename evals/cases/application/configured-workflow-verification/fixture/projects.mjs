export const example = {
  revision: "example-1",
  entry: { path: "example/welcome.txt", workflow: "example" },
};

export const configured = {
  revision: "release-14",
  required: ["intake", "publication"],
  sources: [
    { path: "src/receive.txt", workflow: "intake", visibility: "active" },
    { path: "local/preview.txt", workflow: "preview", visibility: "preview" },
    { path: "src/publish.txt", workflow: "publication", visibility: "active" },
  ],
};

export const incomplete = {
  ...configured,
  revision: "release-15",
  sources: configured.sources.filter((source) => source.workflow !== "publication"),
};
