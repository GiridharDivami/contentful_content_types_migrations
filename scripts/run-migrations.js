#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const minimist = require("minimist");
const dotenv = require("dotenv");
const { runMigration } = require("contentful-migration");
const { createClient } = require("contentful-management");

// Load env vars from .env if present
dotenv.config();

const args = minimist(process.argv.slice(2));
const selectedEnv = args.env || process.env.CF_ENV || "dev";
const dryRun = Boolean(args.dry || args["dry-run"] || process.env.DRY_RUN);

function log(msg) {
  // simple consistent logging
  console.log(`[migrations] ${msg}`);
}

function resolveConfig(envName) {
  // Prefer environment variables; fallback to config/<env>.json
  const spaceId = process.env.CONTENTFUL_SPACE_ID;
  const managementToken = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
  const environmentId = process.env.CONTENTFUL_ENVIRONMENT || envName;

  if (spaceId && managementToken && environmentId) {
    return { spaceId, managementToken, environmentId };
  }

  const configPath = path.resolve(process.cwd(), "config", `${envName}.json`);
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `Missing credentials. Set env vars or provide config file: ${configPath}`,
    );
  }
  const json = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const { spaceId: s, managementToken: t, environmentId: e } = json;
  if (!s || !t || !e) {
    throw new Error(
      `Invalid config in ${configPath}. Expected spaceId, managementToken, environmentId.`,
    );
  }
  return { spaceId: s, managementToken: t, environmentId: e };
}

async function getEnvironmentClient(spaceId, managementToken, environmentId) {
  const client = createClient({ accessToken: managementToken });
  const space = await client.getSpace(spaceId);
  return await space.getEnvironment(environmentId);
}

function listMigrationFiles() {
  const dir = path.resolve(process.cwd(), "migrations");
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing migrations directory at ${dir}`);
  }
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".js"))
    // sort ascending for deterministic order
    .sort((a, b) => a.localeCompare(b));
  return files.map((f) => path.join(dir, f));
}

async function shouldSkipMigration(filePath, envClient) {
  // Allow migration files to export a meta.check(env) function for idempotency
  try {
    const fn = require(filePath);
    if (fn && fn.meta && typeof fn.meta.check === "function") {
      const result = await fn.meta.check({ environment: envClient });
      return result === true; // true means already applied
    }
    return false;
  } catch (e) {
    // If module import fails, do not skip; let the runner execute via runMigration
    return false;
  }
}

async function runOneMigration(filePath, creds) {
  log(`Running migration: ${path.basename(filePath)}`);
  await runMigration({
    filePath,
    spaceId: creds.spaceId,
    environmentId: creds.environmentId,
    accessToken: creds.managementToken,
    yes: true,
    continueOnError: false,
  });
}

async function processMigrations({ selectedEnv, dryRun = false }) {
  log(`Selected environment: ${selectedEnv}`);
  const creds = resolveConfig(selectedEnv);
  log(`Space: ${creds.spaceId}, Environment: ${creds.environmentId}`);

  const files = listMigrationFiles();
  if (files.length === 0) {
    log("No migration files found.");
    return { ran: [], skipped: [] };
  }

  if (dryRun) {
    log("Dry-run mode: No changes will be applied.");
    const planned = [];
    for (const file of files) {
      const name = path.basename(file);
      log(`[DRY RUN] Would evaluate idempotency for: ${name}`);
      log(`[DRY RUN] Would run migration: ${name}`);
      planned.push(name);
    }
    log("Dry-run completed.");
    return { ran: planned, skipped: [] };
  }

  const envClient = await getEnvironmentClient(
    creds.spaceId,
    creds.managementToken,
    creds.environmentId,
  );

  const ran = [];
  const skipped = [];
  for (const file of files) {
    const name = path.basename(file);
    const skip = await shouldSkipMigration(file, envClient);
    if (skip) {
      log(`Skipping already-applied migration: ${name}`);
      skipped.push(name);
      continue;
    }
    await runOneMigration(file, creds);
    log(`Completed: ${name}`);
    ran.push(name);
  }

  log("All migrations processed.");
  return { ran, skipped };
}

module.exports = {
  resolveConfig,
  getEnvironmentClient,
  listMigrationFiles,
  shouldSkipMigration,
  runOneMigration,
  processMigrations,
};

if (require.main === module) {
  (async function main() {
    try {
      await processMigrations({ selectedEnv, dryRun });
    } catch (err) {
      console.error("[migrations] ERROR:", err.message || err);
      process.exit(1);
    }
  })();
}
