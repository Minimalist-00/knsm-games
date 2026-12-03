import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { syncCandidatePool } from "../src/lib/candidates-sync";

async function main() {
  const modeArg = process.argv.includes("--incremental")
    ? "incremental"
    : "full";
  const result = await syncCandidatePool({
    mode: modeArg,
    maxPoolSize: 2000,
    log: (msg) => console.log(msg),
  });
  console.log("SYNC_RESULT:", JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error("SYNC_FAILED:", err);
  process.exit(1);
});
