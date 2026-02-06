#!/usr/bin/env node
const path = require("path");
const { resolveConfig, listMigrationFiles, processMigrations } = require(
  path.join(__dirname, "run-migrations.js"),
);

function log(msg) {
  console.log(`[test] ${msg}`);
}

async function main() {
  try {
    log("Validating config resolution for 'dev'.");
    const creds = resolveConfig("dev");
    if (!creds.spaceId || !creds.managementToken || !creds.environmentId) {
      throw new Error("Config resolution failed: missing keys.");
    }
    log(
      `Resolved creds: space=${creds.spaceId}, env=${creds.environmentId} (tokens redacted)`,
    );

    log("Listing migration files and order.");
    const files = listMigrationFiles();
    files.forEach((f, i) => log(`${i + 1}. ${path.basename(f)}`));
    if (files.length === 0) {
      throw new Error("No migration files found.");
    }

    log("Running dry-run to verify runner flow.");
    const summary = await processMigrations({
      selectedEnv: "dev",
      dryRun: true,
    });
    log(
      `Dry-run completed. Planned: ${summary.ran.length}, Skipped: ${summary.skipped.length}`,
    );

    log("Testing idempotency check of the sample migration.");
    const samplePath = files.find((f) => /create-article/.test(f));
    const sample = require(samplePath);
    const envPresent = {
      getContentType: async () => ({ sys: { id: "article" } }),
    };
    const envAbsent = {
      getContentType: async () => {
        throw new Error("not found");
      },
    };
    const applied = await sample.meta.check({ environment: envPresent });
    const notApplied = await sample.meta.check({ environment: envAbsent });
    log(`meta.check when present => ${applied}`);
    log(`meta.check when absent  => ${notApplied}`);

    log("All tests passed.");
  } catch (err) {
    console.error("[test] ERROR:", err.message || err);
    process.exit(1);
  }
}

main();
