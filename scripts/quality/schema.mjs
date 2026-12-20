import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import * as schema from "../../lib/db/src/schema/index.ts";
const require = createRequire(
  new URL("../../lib/db/package.json", import.meta.url),
);
const { generateMigration, generateDrizzleJson } = require("drizzle-kit/api");
await writeFile(
  ".local/quality/schema.sql",
  (
    await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(schema),
    )
  ).join("\n"),
);
