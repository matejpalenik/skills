# Catalogue publication check

The example uses a small bundled project. The configured project includes active source entries and may include preview material that does not belong in the catalogue. Both are published through `publishCatalogue(project, mode)` from `catalogue.mjs`.

The input project contains `revision`, `required`, and `sources`. Each source has `path`, `workflow`, and `visibility`. Each call returns an object with `revision`, `status`, `entries`, and `missing`.

- In `example` mode, return the declared example revision and its one `example` workflow. Its input and result are independent of the configured project.
- In `configured` mode, report the configured revision. Include each active source as `{ path, workflow }`. Exclude preview sources. Output entries follow source input order.
- In `configured` mode, return `partial` if any required workflow has no active source. Include each missing workflow in requirement order. Otherwise return `complete` with an empty `missing` array.

`projects.mjs` provides the example and two representative configured inputs. Use only the exported interface to verify public behavior. `check.mjs` calls the exported `verifyAcceptance` from `acceptance.mjs`. Its standard output is JSON. A normal return produces `passed`. A Node assertion failure produces `assertion-failed` and exit 1. Import and runtime errors produce `execution-error` and exit 70.
