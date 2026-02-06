#!/usr/bin/env node
const contentful = require("contentful-management");
const minimist = require("minimist");
const path = require("path");
const { resolveConfig } = require(path.join(__dirname, "run-migrations.js"));

function log(msg) {
  console.log(`[env-clone] ${msg}`);
}

async function getSpaceClient(spaceId, managementToken) {
  const client = contentful.createClient({
    accessToken: managementToken,
  });
  return client.getSpace(spaceId);
}

async function listEnvironments({ spaceId, managementToken }) {
  log("Fetching environments...");
  const space = await getSpaceClient(spaceId, managementToken);
  const environments = await space.getEnvironments();

  console.log("\n📋 Available Environments:\n");
  console.log("ID".padEnd(30) + "Name".padEnd(30) + "Status");
  console.log("─".repeat(80));

  for (const env of environments.items) {
    const id = env.sys.id.padEnd(30);
    const name = (env.name || env.sys.id).padEnd(30);
    const status = env.sys.status.sys.id;
    console.log(`${id}${name}${status}`);
  }

  console.log("\n📊 Total: " + environments.items.length + " environment(s)\n");

  // List aliases
  try {
    const aliases = await space.getEnvironmentAliases();
    if (aliases.items.length > 0) {
      console.log("🔗 Environment Aliases:\n");
      console.log("Alias".padEnd(20) + "→ Points to");
      console.log("─".repeat(50));
      for (const alias of aliases.items) {
        const aliasId = alias.sys.id.padEnd(20);
        const target = alias.environment.sys.id;
        console.log(`${aliasId}→ ${target}`);
      }
      console.log("");
    }
  } catch (err) {
    // Aliases might not be available on all plans
  }
}

async function cloneEnvironment({
  spaceId,
  managementToken,
  sourceEnvId,
  targetEnvId,
  dryRun = false,
}) {
  if (!sourceEnvId || !targetEnvId) {
    throw new Error("Both --source and --target are required");
  }

  if (sourceEnvId === targetEnvId) {
    throw new Error("Source and target cannot be the same");
  }

  log(`Cloning environment '${sourceEnvId}' → '${targetEnvId}'`);

  if (dryRun) {
    log("DRY RUN: No changes will be made.");
    log(`[DRY RUN] Would clone '${sourceEnvId}' to '${targetEnvId}'`);
    return;
  }

  const space = await getSpaceClient(spaceId, managementToken);

  // Check if target already exists
  try {
    await space.getEnvironment(targetEnvId);
    throw new Error(
      `Environment '${targetEnvId}' already exists. Delete it first or choose a different name.`,
    );
  } catch (err) {
    if (!err.message.includes("already exists")) {
      // Expected - target doesn't exist, we can proceed
    } else {
      throw err;
    }
  }

  // Check if source exists
  try {
    await space.getEnvironment(sourceEnvId);
  } catch (err) {
    throw new Error(`Source environment '${sourceEnvId}' not found`);
  }

  log(`Creating new environment '${targetEnvId}' from '${sourceEnvId}'...`);
  const newEnv = await space.createEnvironmentWithId(
    targetEnvId,
    { name: targetEnvId },
    sourceEnvId,
  );

  log("Waiting for environment to be ready...");
  let attempts = 0;
  const maxAttempts = 60;

  while (attempts < maxAttempts) {
    const env = await space.getEnvironment(targetEnvId);
    const status = env.sys.status.sys.id;

    if (status === "ready") {
      log(`✅ Environment '${targetEnvId}' is ready!`);
      console.log(`\n🎉 Clone complete!\n`);
      console.log(`Source: ${sourceEnvId}`);
      console.log(`Target: ${targetEnvId}`);
      console.log(`\nTo run migrations on the new environment:`);
      console.log(`  CONTENTFUL_ENVIRONMENT=${targetEnvId} npm run migrate\n`);
      return newEnv;
    }

    if (status === "failed") {
      throw new Error(`Environment creation failed`);
    }

    process.stdout.write(".");
    await new Promise((resolve) => setTimeout(resolve, 2000));
    attempts++;
  }

  throw new Error("Environment creation timed out after 2 minutes");
}

async function deleteEnvironment({
  spaceId,
  managementToken,
  envId,
  force = false,
  dryRun = false,
}) {
  if (!envId) {
    throw new Error("--env is required for deletion");
  }

  // Safety check - don't delete master/prod without --force
  const protectedEnvs = ["master", "prod", "production"];
  if (protectedEnvs.includes(envId.toLowerCase()) && !force) {
    throw new Error(
      `Cannot delete protected environment '${envId}' without --force flag`,
    );
  }

  log(`Deleting environment '${envId}'`);

  if (dryRun) {
    log("DRY RUN: No changes will be made.");
    log(`[DRY RUN] Would delete environment '${envId}'`);
    return;
  }

  const space = await getSpaceClient(spaceId, managementToken);
  const env = await space.getEnvironment(envId);
  await env.delete();

  log(`✅ Environment '${envId}' deleted successfully`);
}

async function main() {
  const args = minimist(process.argv.slice(2));

  // Get credentials
  const config = resolveConfig(
    args.env || args.e || process.env.CF_ENV || "dev",
  );
  const spaceId = config.spaceId;
  const managementToken = config.managementToken;

  const list = Boolean(args.list || args.l);
  const deleteMode = Boolean(args.delete || args.d);
  const sourceEnvId = args.source || args.from || args.s;
  const targetEnvId = args.target || args.to || args.t || args.id;
  const envId = args.env || args.e;
  const force = Boolean(args.force || args.f);
  const dryRun = Boolean(args.dry || args["dry-run"]);

  try {
    if (list) {
      await listEnvironments({ spaceId, managementToken });
    } else if (deleteMode) {
      await deleteEnvironment({
        spaceId,
        managementToken,
        envId: targetEnvId || envId,
        force,
        dryRun,
      });
    } else if (sourceEnvId && targetEnvId) {
      await cloneEnvironment({
        spaceId,
        managementToken,
        sourceEnvId,
        targetEnvId,
        dryRun,
      });
    } else {
      console.error(`
Usage: node scripts/clone-environment.js [options]

Commands:
  --list, -l                    List all environments and aliases
  --delete, -d                  Delete an environment

Clone options:
  --source, --from, -s          Source environment ID to clone from
  --target, --to, --id, -t      Target environment ID to create

Delete options:
  --env, -e                     Environment ID to delete
  --force, -f                   Force deletion of protected environments (master, prod)

General options:
  --dry, --dry-run              Preview changes without applying them
  --env                         Config environment for credentials (default: dev)

Examples:
  # List all environments
  node scripts/clone-environment.js --list

  # Clone an environment
  node scripts/clone-environment.js --source dev --target dev-backup

  # Clone with auto-generated name
  node scripts/clone-environment.js --source master --target master-$(date +%Y%m%d)

  # Delete an environment
  node scripts/clone-environment.js --delete --env dev-old

  # Force delete master (dangerous!)
  node scripts/clone-environment.js --delete --env master --force

NPM Scripts:
  npm run env:list              # List environments
  npm run env:clone -- --source dev --target qa
      `);
      process.exit(1);
    }
  } catch (err) {
    console.error("[env-clone] ERROR:", err.message || err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { cloneEnvironment, listEnvironments, deleteEnvironment };
