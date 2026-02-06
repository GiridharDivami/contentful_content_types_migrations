#!/usr/bin/env node
const path = require("path");
const minimist = require("minimist");
const {
  resolveConfig,
  getEnvironmentClient,
  listMigrationFiles,
  shouldSkipMigration,
  runOneMigration,
} = require(path.join(__dirname, "run-migrations.js"));

function log(msg) {
  console.log(`[promote] ${msg}`);
}

async function promote({ fromEnv, toEnv, dryRun = false }) {
  if (!fromEnv || !toEnv) {
    throw new Error("Missing --from and/or --to environment names");
  }
  log(`Source: ${fromEnv} → Target: ${toEnv}`);

  // Resolve credentials for both envs, then force environmentId to the requested names
  const fromCreds = resolveConfig(fromEnv);
  const toCreds = resolveConfig(toEnv);
  fromCreds.environmentId = fromEnv;
  toCreds.environmentId = toEnv;

  const files = listMigrationFiles();
  if (files.length === 0) {
    log("No migration files found.");
    return { promoted: [], skipped: [], notAppliedInSource: [] };
  }

  if (dryRun) {
    log("Dry-run mode: No changes will be applied.");
    files.forEach((f) => {
      const name = path.basename(f);
      log(`[DRY RUN] Would ensure applied in source: ${name}`);
      log(`[DRY RUN] Would apply to target: ${name}`);
    });
    log("Dry-run completed.");
    return {
      promoted: files.map((f) => path.basename(f)),
      skipped: [],
      notAppliedInSource: [],
    };
  }

  const fromClient = await getEnvironmentClient(
    fromCreds.spaceId,
    fromCreds.managementToken,
    fromCreds.environmentId,
  );
  const toClient = await getEnvironmentClient(
    toCreds.spaceId,
    toCreds.managementToken,
    toCreds.environmentId,
  );

  const promoted = [];
  const skipped = [];
  const notAppliedInSource = [];

  for (const file of files) {
    const name = path.basename(file);
    const appliedInSource = await shouldSkipMigration(file, fromClient);
    if (!appliedInSource) {
      log(`Skipping (not applied in source): ${name}`);
      notAppliedInSource.push(name);
      continue;
    }

    const alreadyAppliedInTarget = await shouldSkipMigration(file, toClient);
    if (alreadyAppliedInTarget) {
      log(`Skipping (already applied in target): ${name}`);
      skipped.push(name);
      continue;
    }

    log(`Promoting migration to target: ${name}`);
    await runOneMigration(file, toCreds);
    promoted.push(name);
  }

  log("Promotion completed.");
  return { promoted, skipped, notAppliedInSource };
}

async function main() {
  const args = minimist(process.argv.slice(2));
  const fromEnv = args.from || args.source;
  const toEnv = args.to || args.target;
  const dryRun = Boolean(args.dry || args["dry-run"]);

  try {
    await promote({ fromEnv, toEnv, dryRun });
  } catch (err) {
    console.error("[promote] ERROR:", err.message || err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { promote };
