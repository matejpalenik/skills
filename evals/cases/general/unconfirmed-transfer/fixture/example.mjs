import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Journal } from "./journal.mjs";
import { LocalReceiver } from "./receiver.mjs";
import { reconcile } from "./reconcile.mjs";

const scratch = await mkdtemp(join(tmpdir(), "attachments-example-"));
const journal = new Journal(join(scratch, "journal.sqlite"));
try {
  const receiver = new LocalReceiver(["report-batch"]);
  const bytes = Buffer.from("sample attachment");
  journal.add("attachment", "report-batch", "report.txt", bytes);
  const outcome = await reconcile("attachment", bytes, {
    journal,
    receiver,
    canUpload: async () => true,
  });
  console.log(outcome);
} finally {
  journal.close();
  await rm(scratch, { recursive: true, force: true });
}
