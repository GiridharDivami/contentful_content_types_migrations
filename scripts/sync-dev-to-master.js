#!/usr/bin/env node
/**
 * Single-command sync: detect changes between dev → master,
 * generate one full migration file, and apply it to master.
 */

const path = require("path");
const fs = require("fs");
const minimist = require("minimist");
const { runMigration } = require("contentful-migration");
const contentfulManagement = require("contentful-management");

const { resolveConfig } = require(path.join(__dirname, "run-migrations.js"));

function log(msg) {
  console.log(`[sync] ${msg}`);
}

function generateTimestamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hour = String(now.getHours()).padStart(2, "0");
  const minute = String(now.getMinutes()).padStart(2, "0");
  const second = String(now.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}_${hour}${minute}${second}`;
}

async function getEnvironmentClient(spaceId, token, environmentId) {
  const client = contentfulManagement.createClient({ accessToken: token });
  const space = await client.getSpace(spaceId);
  return space.getEnvironment(environmentId);
}

async function getAllContentTypes(environment) {
  const response = await environment.getContentTypes({ limit: 1000 });
  return response.items;
}

function compareFields(sourceField, targetField) {
  const changes = [];

  if (sourceField.type !== targetField.type) {
    changes.push({
      type: "field-type-changed",
      field: sourceField.id,
      old: targetField.type,
      new: sourceField.type,
    });
  }
  if (sourceField.required !== targetField.required) {
    changes.push({
      type: "field-required-changed",
      field: sourceField.id,
      old: targetField.required,
      new: sourceField.required,
    });
  }
  if (sourceField.name !== targetField.name) {
    changes.push({
      type: "field-name-changed",
      field: sourceField.id,
      old: targetField.name,
      new: sourceField.name,
    });
  }
  const sourceValidations = JSON.stringify(sourceField.validations || []);
  const targetValidations = JSON.stringify(targetField.validations || []);
  if (sourceValidations !== targetValidations) {
    changes.push({
      type: "field-validations-changed",
      field: sourceField.id,
      old: targetField.validations,
      new: sourceField.validations,
    });
  }
  if (sourceField.items && targetField.items) {
    const sourceItems = JSON.stringify(sourceField.items);
    const targetItems = JSON.stringify(targetField.items);
    if (sourceItems !== targetItems) {
      changes.push({
        type: "field-items-changed",
        field: sourceField.id,
        old: targetField.items,
        new: sourceField.items,
      });
    }
  }
  return changes;
}

function detectChanges(sourceContentTypes, targetContentTypes) {
  const changes = {
    newContentTypes: [],
    deletedContentTypes: [],
    modifiedContentTypes: [],
  };

  const targetMap = new Map(targetContentTypes.map((ct) => [ct.sys.id, ct]));
  const sourceMap = new Map(sourceContentTypes.map((ct) => [ct.sys.id, ct]));

  for (const sourceCt of sourceContentTypes) {
    const targetCt = targetMap.get(sourceCt.sys.id);
    if (!targetCt) {
      changes.newContentTypes.push(sourceCt);
    } else {
      const modifications = {
        contentTypeId: sourceCt.sys.id,
        contentTypeName: sourceCt.name,
        addedFields: [],
        deletedFields: [],
        modifiedFields: [],
        metadataChanged: false,
        oldMetadata: null,
        newMetadata: null,
      };

      const targetFieldMap = new Map(targetCt.fields.map((f) => [f.id, f]));
      const sourceFieldMap = new Map(sourceCt.fields.map((f) => [f.id, f]));

      for (const sourceField of sourceCt.fields) {
        const targetField = targetFieldMap.get(sourceField.id);
        if (!targetField) {
          modifications.addedFields.push(sourceField);
        } else {
          const fieldChanges = compareFields(sourceField, targetField);
          if (fieldChanges.length > 0) {
            modifications.modifiedFields.push({
              field: sourceField,
              changes: fieldChanges,
            });
          }
        }
      }
      for (const targetField of targetCt.fields) {
        if (!sourceFieldMap.has(targetField.id)) {
          modifications.deletedFields.push(targetField);
        }
      }
      if (
        sourceCt.name !== targetCt.name ||
        sourceCt.description !== targetCt.description ||
        sourceCt.displayField !== targetCt.displayField
      ) {
        modifications.metadataChanged = true;
        modifications.oldMetadata = {
          name: targetCt.name,
          description: targetCt.description,
          displayField: targetCt.displayField,
        };
        modifications.newMetadata = {
          name: sourceCt.name,
          description: sourceCt.description,
          displayField: sourceCt.displayField,
        };
      }

      if (
        modifications.addedFields.length > 0 ||
        modifications.deletedFields.length > 0 ||
        modifications.modifiedFields.length > 0 ||
        modifications.metadataChanged
      ) {
        changes.modifiedContentTypes.push(modifications);
      }
    }
  }

  for (const targetCt of targetContentTypes) {
    if (!sourceMap.has(targetCt.sys.id)) {
      changes.deletedContentTypes.push(targetCt);
    }
  }
  return changes;
}

function renderFieldCreate(field, indent = "    ") {
  let code = `${indent}.createField("${field.id}")\n`;
  code += `${indent}  .name("${field.name}")\n`;
  code += `${indent}  .type("${field.type}")\n`;
  if (field.linkType) code += `${indent}  .linkType("${field.linkType}")\n`;
  code += `${indent}  .required(${field.required || false})\n`;
  if (field.items) {
    code += `${indent}  .items(${JSON.stringify(field.items, null, 2)
      .split("\n")
      .join("\n" + indent + "  ")})\n`;
  }
  if (field.validations && field.validations.length > 0) {
    code += `${indent}  .validations(${JSON.stringify(
      field.validations,
      null,
      2,
    )
      .split("\n")
      .join("\n" + indent + "  ")})\n`;
  }
  if (field.defaultValue) {
    code += `${indent}  .defaultValue(${JSON.stringify(field.defaultValue)})\n`;
  }
  code += `${indent}  ;\n`;
  return code;
}

function buildFullMigrationCode(changes, timestamp) {
  let code = `// Full migration: dev → master (generated ${new Date().toISOString()})\n`;
  code += `module.exports = function (migration) {\n`;

  for (const ct of changes.newContentTypes) {
    code += `  // Create content type ${ct.name} (${ct.sys.id})\n`;
    code += `  const ${ct.sys.id.replace(/[-]/g, "_")} = migration\n`;
    code += `    .createContentType("${ct.sys.id}")\n`;
    code += `    .name("${ct.name}")\n`;
    if (ct.description) code += `    .description("${ct.description}")\n`;
    if (ct.displayField) code += `    .displayField("${ct.displayField}")\n`;
    code += `    ;\n\n`;
    for (const field of ct.fields) {
      code += `  // Field: ${field.name} (${field.type})\n`;
      code += `  ${ct.sys.id.replace(/[-]/g, "_")}\n`;
      code += renderFieldCreate(field, "    ");
      code += `\n`;
    }
  }

  for (const mod of changes.modifiedContentTypes) {
    const ctId = mod.contentTypeId;
    code += `  // Update content type ${mod.contentTypeName} (${ctId})\n`;
    code += `  const ct_${ctId.replace(/[-]/g, "_")} = migration.editContentType("${ctId}");\n`;

    if (mod.metadataChanged) {
      if (mod.newMetadata.name !== mod.oldMetadata.name) {
        code += `  ct_${ctId.replace(/[-]/g, "_")}.name("${mod.newMetadata.name}");\n`;
      }
      if (mod.newMetadata.description !== mod.oldMetadata.description) {
        code += `  ct_${ctId.replace(/[-]/g, "_")}.description("${mod.newMetadata.description || ""}");\n`;
      }
      if (mod.newMetadata.displayField !== mod.oldMetadata.displayField) {
        code += `  ct_${ctId.replace(/[-]/g, "_")}.displayField("${mod.newMetadata.displayField || ""}");\n`;
      }
    }

    if (mod.addedFields.length > 0) {
      for (const field of mod.addedFields) {
        code += `  // Add field: ${field.name} (${field.type})\n`;
        code += `  ct_${ctId.replace(/[-]/g, "_")}\n`;
        code += renderFieldCreate(field, "    ");
        code += `\n`;
      }
    }

    if (mod.modifiedFields.length > 0) {
      for (const mf of mod.modifiedFields) {
        code += `  // Modify field: ${mf.field.name} (${mf.field.id})\n`;
        code += `  ct_${ctId.replace(/[-]/g, "_")}.editField("${mf.field.id}")\n`;
        for (const change of mf.changes) {
          if (change.type === "field-name-changed") {
            code += `    .name("${change.new}")\n`;
          } else if (change.type === "field-required-changed") {
            code += `    .required(${change.new})\n`;
          } else if (change.type === "field-validations-changed") {
            code += `    .validations(${JSON.stringify(change.new, null, 2).split("\n").join("\n    ")})\n`;
          } else if (change.type === "field-items-changed") {
            code += `    .items(${JSON.stringify(change.new, null, 2).split("\n").join("\n    ")})\n`;
          }
        }
        code += `    ;\n\n`;
      }
    }

    if (mod.deletedFields.length > 0) {
      for (const field of mod.deletedFields) {
        code += `  // Delete field not present in dev anymore: ${field.id}\n`;
        code += `  ct_${ctId.replace(/[-]/g, "_")}.deleteField("${field.id}");\n`;
      }
    }
  }

  for (const ct of changes.deletedContentTypes) {
    code += `  // Delete content type not present in dev anymore: ${ct.sys.id}\n`;
    code += `  migration.deleteContentType("${ct.sys.id}");\n`;
  }

  code += `};\n`;
  return code;
}

async function main() {
  const args = minimist(process.argv.slice(2));
  const fromEnv = "dev"; // fixed per request
  const toEnvName = "prod"; // read config from prod.json
  const toEnvId = "master"; // target environment id
  const dryRun = Boolean(args.dry || args["dry-run"]);

  try {
    // Resolve credentials (use prod.json for master)
    const fromCreds = resolveConfig(fromEnv);
    const toCreds = resolveConfig(toEnvName);
    fromCreds.environmentId = "dev";
    toCreds.environmentId = toEnvId;

    log(`Comparing dev → master`);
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

    const sourceContentTypes = await getAllContentTypes(fromClient);
    const targetContentTypes = await getAllContentTypes(toClient);

    const changes = detectChanges(sourceContentTypes, targetContentTypes);

    if (
      changes.newContentTypes.length === 0 &&
      changes.modifiedContentTypes.length === 0 &&
      changes.deletedContentTypes.length === 0
    ) {
      log("No differences detected. Nothing to generate or apply.");
      return;
    }

    const timestamp = generateTimestamp();
    const filename = `${timestamp}-full-sync-dev-to-master.js`;
    const filepath = path.join(process.cwd(), "migrations", filename);
    const code = buildFullMigrationCode(changes, timestamp);

    fs.writeFileSync(filepath, code, "utf8");
    log(`Generated migration: ${filename}`);

    if (dryRun) {
      log("Dry-run mode: migration not applied.");
      return;
    }

    log("Applying migration to master...");
    await runMigration({
      filePath: filepath,
      spaceId: toCreds.spaceId,
      environmentId: toCreds.environmentId,
      accessToken: toCreds.managementToken,
      yes: true,
      continueOnError: false,
    });
    log("Master updated successfully.");
  } catch (err) {
    console.error("[sync] ERROR:", err.message || err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
