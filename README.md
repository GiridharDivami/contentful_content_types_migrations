# 🚀 Contentful Migration Framework

> A crisp, fun, and practical guide to syncing your Contentful content model — with a special focus on the one-command Dev → Master sync.

---

## ⚡ One-Command Sync: Dev → Master

Keep your production model perfectly aligned with development using a single command:

```bash
npm run sync
# Preview only (no apply):
node scripts/sync-dev-to-master.js --dry
# alias supported:
node scripts/sync-dev-to-master.js --dry-run
```

### What the sync does

- Connects to Contentful using `config/dev.json` (source) and `config/prod.json` (target)
- Forces environment mapping: `dev` → `master`
- Fetches all content types from both environments and diffs:
  - New content types in `dev`
  - Deleted content types from `master`
  - Field-level changes (`name`, `required`, `validations`, `items`)
  - Content type metadata (`name`, `description`, `displayField`)
- Generates ONE migration in `migrations/` named `YYYYMMDD_HHMMSS-full-sync-dev-to-master.js`
- Applies the migration to `master` (skipped in `--dry/--dry-run`)

### Guardrails & limits

- Structure-only: content types and fields; no entry changes
- Field type changes are detected but not auto-applied (manual, safer)
- Stops on first error; logs progress with `[sync]` messages
- If there are no differences, no file is created and nothing is applied

---

## 🧭 Quick Start

1. Install dependencies

```bash
npm install
```

2. Provide credentials (choose one)

- Environment variables (recommended)

```bash
# .env or your shell
CONTENTFUL_SPACE_ID=your_space_id
CONTENTFUL_ENVIRONMENT=dev
CONTENTFUL_MANAGEMENT_TOKEN=CFPAT-your_token
CF_ENV=dev # optional default
```

### Where to find these in Contentful

- Space ID:
  - In the Contentful web app, open your space
  - Go to Settings → General settings
  - Copy the Space ID shown near the top
- Environment name:
  - Go to Settings → Environments
  - Use the environment’s name (e.g., `dev`, `qa`, `master`)
  - To create a new one: click Add environment → pick a name
- Management (CMA) token:
  - Go to Settings → CMA tokens
  - Click Generate personal token
  - Give it a name, copy the token immediately, and keep it secret

Add them to your `.env`:

```bash
CONTENTFUL_SPACE_ID=abc123xyz456
CONTENTFUL_ENVIRONMENT=dev
CONTENTFUL_MANAGEMENT_TOKEN=CFPAT-your_token_here_keep_it_secret
CF_ENV=dev
```

- Config files (simple local dev)

Create `config/dev.json`, `config/prod.json`:

```json
{
  "spaceId": "your_space_id",
  "environmentId": "dev",
  "managementToken": "your_management_token"
}
```

3. Run the sync

```bash
npm run sync
```

4. Dry-run (safe preview)

```bash
node scripts/sync-dev-to-master.js --dry
```

Outputs:

- A single migration at `migrations/YYYYMMDD_HHMMSS-full-sync-dev-to-master.js`
- Clear console logs indicating detected diffs and apply status

---

## 🔍 How the Sync Diff Works

The sync script (`scripts/sync-dev-to-master.js`) compares `dev` and `master` using the Contentful Management API:

- Content Type metadata: `name`, `description`, `displayField`
- Field existence: added vs deleted
- Field properties: `name`, `required`, `validations`, `items` (array/link), `linkType`

Generated migration uses the Contentful Migration DSL:

- `createContentType`, `editContentType`
- `createField`, `editField`, `deleteField`
- `deleteContentType`

Type changes are called out in logs but excluded from automatic changes for safety.

---

## 🧪 Troubleshooting

- Missing credentials: set env vars or use `config/<env>.json`
- Wrong target environment: inline override when needed

```bash
CONTENTFUL_ENVIRONMENT=master node scripts/sync-dev-to-master.js --dry
```

- Network/permissions: ensure the CMA token has write access and space/env IDs are correct
- "Already exists" warnings: expected during diffs; the script handles idempotency by generating precise edits
- No migration created: there were no diffs — you’re already in sync

---

## 📦 Other Commands (Quick Reference)

While the sync is the star of the show, the framework includes complementary tools:

- `scripts/run-migrations.js` — Run ordered migration files on a chosen environment
- `scripts/promote-env.js` — Apply only missing migrations from source to target (traditional promotion)
- `scripts/promote-with-alias.js` — Clone + apply migrations + switch alias (zero-downtime, instant rollback)
- `scripts/clone-environment.js` — Create/delete environments
- `scripts/test-migrations.js` — Local harness to validate ordering, checks, and dry-run behavior

See `docs/MIGRATION_METHODS.md` for a comparison of all methods and why hybrid aliasing shines in production.

---

## 🔐 Credential Tips

- Never commit real tokens; use `.env` or CI secrets
- Rotate tokens periodically
- Prefer environment variables in CI and production

---

## 🤖 CI Ideas

- Run a dry sync in PRs to preview structural changes:

```yaml
name: Content Model Sync (Dry)

on: [pull_request]

jobs:
  dry-sync:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: "18"
      - run: npm install
      - name: Dry sync dev→master
        env:
          CONTENTFUL_SPACE_ID: ${{ secrets.CONTENTFUL_SPACE_ID }}
          CONTENTFUL_MANAGEMENT_TOKEN: ${{ secrets.CONTENTFUL_MANAGEMENT_TOKEN }}
          CONTENTFUL_ENVIRONMENT: dev
        run: node scripts/sync-dev-to-master.js --dry
```

For production rollouts, consider the alias-based flow:

```bash
npm run promote:alias:new -- --from dev --alias master-next
# smoke test master-next
npm run promote:alias -- --from master-next --alias master
```

---

## 🎯 Best Practices

- Keep migrations atomic; prefer additive changes
- Test on `dev` before promoting
- Use `--dry` to preview changes and catch surprises
- Handle field type migrations manually to avoid data loss

---

## 📚 What’s Included (POC)

Sample migrations creating a complete `article` type:

- `20260204_0001-create-article.js` — Base type and controls
- `20260204_0002-add-summary-to-article.js` — Summary field
- `20260206_0003-extend-article.js` — Slug, date, tags

Run them on dev:

```bash
npm run migrate:dev
```

---

## 🎉 You’re Set

- Install, configure, and run `npm run sync` to align `master` with `dev`
- Use `--dry` for safe previews
- Promote with aliasing for zero-downtime releases

## Happy migrating! ✨

<div align="center">

Made with ❤️ for content teams who ship fast

</div>
