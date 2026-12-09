import path from "node:path";
import { auditCatalog, scanInbox } from "../src/lib/inbox-scanner.ts";

const args = new Set(process.argv.slice(2));
const inboxDir = path.resolve("inbox");
const catalogDir = path.resolve("src/content/photographs");

if (args.has("--audit")) {
  const report = await auditCatalog(catalogDir);
  console.log(JSON.stringify(report, null, 2));
} else {
  const report = await scanInbox(inboxDir, catalogDir);
  console.log(JSON.stringify(report, null, 2));
}
