#!/usr/bin/env node
const path = require("path");
const minimist = require("minimist");
const contentful = require("contentful-management");
const {
  resolveConfig,
  getEnvironmentClient,
  listMigrationFiles,
  shouldSkipMigration,
  runOneMigration,
} = require(path.join(__dirname, "run-migrations.js"));

function log(msg) {
  console.log(`[promote-alias] ${msg}`);
}

/**
 * HYBRID APPROACH: Migration-based + Environment Aliasing
 *
 * This combines the best of both worlds:
 * 1. Run migrations on a working environment (e.g., dev-v123)
 * 2. Test thoroughly
 * 3. Switch the production alias (e.g., 'master') to point to the tested environment
 *
 * Benefits:
 * - Zero-downtime deployment
 * - Instant rollback (just switch alias back)
 * - Safe testing before promotion
 * - Version controlled changes
 */

async function getSpaceClient(spaceId, managementToken) {
  const client = contentful.createClient({
    accessToken: managementToken,
  });
  return client.getSpace(spaceId);
}

async function createEnvironmentWithMigrations({
  spaceId,
  managementToken,
  sourceEnvId,
  newEnvId,
  applyMigrations = true,
}) {
  log(`Creating new environment '${newEnvId}' from '${sourceEnvId}'...`);

  const space = await getSpaceClient(spaceId, managementToken);
  const sourceEnv = await space.getEnvironment(sourceEnvId);

  // Clone the environment
  const newEnv = await space.createEnvironmentWithId(
    newEnvId,
    {
      name: newEnvId,
    },
    sourceEnvId,
  );

  log(`Environment '${newEnvId}' created successfully.`);

  // Wait for environment to be ready
  let attempts = 0;
  const maxAttempts = 30;
  while (attempts < maxAttempts) {
    const env = await space.getEnvironment(newEnvId);
    if (env.sys.status.sys.id === "ready") {
      log(`Environment '${newEnvId}' is ready.`);
      break;
    }
    log(
      `Waiting for environment to be ready... (${attempts + 1}/${maxAttempts})`,
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));
    attempts++;
  }

  if (applyMigrations) {
    log(`Applying pending migrations to '${newEnvId}'...`);
    const files = listMigrationFiles();
    const envClient = await getEnvironmentClient(
      spaceId,
      managementToken,
      newEnvId,
    );

    let applied = 0;
    for (const file of files) {
      const name = path.basename(file);
      const alreadyApplied = await shouldSkipMigration(file, envClient);

      if (!alreadyApplied) {
        log(`Applying: ${name}`);
        await runOneMigration(file, {
          spaceId,
          managementToken,
          environmentId: newEnvId,
        });
        applied++;
      } else {
        log(`Already applied: ${name}`);
      }
    }

    log(`Applied ${applied} new migration(s) to '${newEnvId}'.`);
  }

  return newEnv;
}

async function updateAlias({ spaceId, managementToken, aliasId, targetEnvId }) {
  log(`Updating alias '${aliasId}' to point to '${targetEnvId}'...`);

  const space = await getSpaceClient(spaceId, managementToken);

  try {
    const alias = await space.getEnvironmentAlias(aliasId);
    alias.environment = {
      sys: { type: "Link", linkType: "Environment", id: targetEnvId },
    };
    const updated = await alias.update();
    log(`✅ Alias '${aliasId}' now points to '${targetEnvId}'`);
    return updated;
  } catch (err) {
    if (err.message.includes("not found")) {
      log(`Creating new alias '${aliasId}' pointing to '${targetEnvId}'...`);
      const alias = await space.createEnvironmentAliasWithId(aliasId, {
        environment: {
          sys: { type: "Link", linkType: "Environment", id: targetEnvId },
        },
      });
      log(`✅ Created alias '${aliasId}' → '${targetEnvId}'`);
      return alias;
    }
    throw err;
  }
}

async function getCurrentAlias({ spaceId, managementToken, aliasId }) {
  const space = await getSpaceClient(spaceId, managementToken);
  try {
    const alias = await space.getEnvironmentAlias(aliasId);
    return alias.environment.sys.id;
  } catch (err) {
    return null;
  }
}

async function promoteWithAlias({
  spaceId,
  managementToken,
  sourceEnvId,
  aliasId,
  createNew = false,
  newEnvId = null,
  dryRun = false,
}) {
  if (!sourceEnvId || !aliasId) {
    throw new Error("Missing required parameters: sourceEnvId and aliasId");
  }

  log(`=== Hybrid Migration + Aliasing Promotion ===`);
  log(`Source Environment: ${sourceEnvId}`);
  log(`Target Alias: ${aliasId}`);

  const currentTarget = await getCurrentAlias({
    spaceId,
    managementToken,
    aliasId,
  });
  if (currentTarget) {
    log(`Current alias '${aliasId}' → '${currentTarget}'`);
  } else {
    log(`Alias '${aliasId}' does not exist yet.`);
  }

  if (dryRun) {
    log("DRY RUN: No changes will be made.");
    if (createNew) {
      log(
        `[DRY RUN] Would create new environment: ${newEnvId || `${sourceEnvId}-${Date.now()}`}`,
      );
      log(`[DRY RUN] Would apply migrations to new environment`);
      log(`[DRY RUN] Would update alias '${aliasId}' to new environment`);
    } else {
      log(`[DRY RUN] Would update alias '${aliasId}' → '${sourceEnvId}'`);
    }
    return;
  }

  let targetEnvId = sourceEnvId;

  if (createNew) {
    // Create a new versioned environment
    if (!newEnvId) {
      const timestamp = new Date()
        .toISOString()
        .split("T")[0]
        .replace(/-/g, "");
      const random = Math.floor(Math.random() * 1000)
        .toString()
        .padStart(3, "0");
      newEnvId = `${sourceEnvId}-${timestamp}-${random}`;
    }

    await createEnvironmentWithMigrations({
      spaceId,
      managementToken,
      sourceEnvId,
      newEnvId,
      applyMigrations: true,
    });

    targetEnvId = newEnvId;
  }

  // Update the alias
  await updateAlias({ spaceId, managementToken, aliasId, targetEnvId });

  log(`✅ Promotion complete! '${aliasId}' now points to '${targetEnvId}'`);
  if (currentTarget && currentTarget !== targetEnvId) {
    log(
      `💡 Rollback tip: To rollback, run: npm run alias:rollback -- --alias ${aliasId} --target ${currentTarget}`,
    );
  }
}

async function main() {
  const args = minimist(process.argv.slice(2));

  const config = resolveConfig(
    args.env || args.e || process.env.CF_ENV || "dev",
  );
  const spaceId = config.spaceId;
  const managementToken = config.managementToken;

  const sourceEnvId = args.from || args.source;
  const aliasId = args.alias || args.to || args.target;
  const createNew = Boolean(args.new || args["create-new"]);
  const newEnvId = args["new-env-id"] || args.id;
  const dryRun = Boolean(args.dry || args["dry-run"]);

  if (!sourceEnvId || !aliasId) {
    console.error(`
Usage: node scripts/promote-with-alias.js [options]

Required:
  --from, --source          Source environment ID
  --alias, --to, --target   Alias ID to update

Options:
  --new, --create-new       Create a new versioned environment before updating alias
  --new-env-id, --id        Custom ID for new environment (auto-generated if not provided)
  --dry, --dry-run          Preview changes without applying them
  --env, -e                 Config environment to use for credentials (default: dev)

Examples:
  # Direct alias update (instant switch)
  node scripts/promote-with-alias.js --from dev-v2 --alias master

  # Create new versioned environment, apply migrations, then switch alias
  node scripts/promote-with-alias.js --from dev --alias master --new

  # Dry run to preview
  node scripts/promote-with-alias.js --from dev --alias master --new --dry
    `);
    process.exit(1);
  }

  try {
    await promoteWithAlias({
      spaceId,
      managementToken,
      sourceEnvId,
      aliasId,
      createNew,
      newEnvId,
      dryRun,
    });
  } catch (err) {
    console.error("[promote-alias] ERROR:", err.message || err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  promoteWithAlias,
  updateAlias,
  getCurrentAlias,
  createEnvironmentWithMigrations,
};
