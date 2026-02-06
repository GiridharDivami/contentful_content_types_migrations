# 🚀 Contentful Migration Framework

> _Your friendly neighborhood content model migration system_ 🦸‍♂️

A **zero-drama, maximum-productivity** framework for managing Contentful structure migrations across environments. Think database migrations, but for your content types—versioned, ordered, and ready to promote from `dev` → `qa` → `prod` with confidence.

## ⭐ Our Strategy: Hybrid Migration + Aliasing

This framework uses a **best-in-class hybrid approach** combining:

- 🔒 **Migration scripts** for version-controlled, auditable changes
- 🚀 **Environment aliasing** for instant, zero-downtime deployments
- ⏪ **Instant rollback** capability if issues arise

**Why?** Traditional migrations are safe but slow. Aliasing is fast but lacks version control. We combine both for **maximum confidence + speed**.

📖 **See [docs/MIGRATION_METHODS.md](docs/MIGRATION_METHODS.md) for detailed comparison of all 6 migration methods and why we chose this approach.**

## 📁 Project Structure

```
📂 migrations/                  # 🗂️  Ordered migration files (structure-only)
  ├── 20260204_0001-create-article.js
  ├── 20260204_0002-add-summary-to-article.js
  └── 20260206_0003-extend-article.js
📂 scripts/
  ├── run-migrations.js         # 🏃 Migration runner
  ├── promote-env.js            # 🚢 Traditional environment promotion
  ├── promote-with-alias.js     # ⭐ Hybrid promotion (NEW!)
  ├── clone-environment.js      # 📋 Environment cloning utility
  └── test-migrations.js        # 🧪 Local test harness
📂 config/                      # ⚙️  Env-specific config (optional)
  ├── dev.json
  ├── qa.json
  └── prod.json
📂 docs/
  └── MIGRATION_METHODS.md      # 📚 Complete guide to all migration methods
📄 .env.example                 # 🔐 Environment variables template
📄 package.json                 # 📦 Dependencies and scripts
📄 README.md                    # 📖 You are here!
```

---

## 🔐 Credentials & Configuration

You can provide credentials in two ways:

### Option 1: Environment Variables (Recommended 👍)

Perfect for local development and CI/CD pipelines:

#### Required Variables

- **`CONTENTFUL_SPACE_ID`** — Your Contentful space ID
  - **What it is:** A unique identifier for your Contentful space (e.g., `abc123xyz`)
  - **How to get it:**
    1. Log in to [Contentful](https://app.contentful.com)
    2. Select your space
    3. Go to **Settings** → **General settings**
    4. Copy the **Space ID** from the top of the page

- **`CONTENTFUL_ENVIRONMENT`** — Target environment (`dev`, `qa`, `prod`, `master`)
  - **What it is:** The specific environment within your space where migrations will run
  - **How to get it:**
    1. In Contentful, go to **Settings** → **Environments**
    2. Use the name of your target environment (default is `master`)
    3. Or create a new environment: Click **Add environment** → Name it (e.g., `dev`, `qa`)

- **`CONTENTFUL_MANAGEMENT_TOKEN`** — Your CMA token (keep it secret! 🤫)
  - **What it is:** A personal access token that grants API access to manage content models
  - **How to create it:**
    1. Go to **Settings** → **CMA tokens** (or visit [https://app.contentful.com/account/profile/cma_tokens](https://app.contentful.com/account/profile/cma_tokens))
    2. Click **Generate personal token**
    3. Give it a descriptive name (e.g., "Migration Runner")
    4. Copy the token **immediately** — you won't see it again!
  - **⚠️ Security:** Treat this like a password. Never commit it to version control.

#### Optional Variables

- **`CF_ENV`** (optional) — Default environment if `--env` not specified
  - **What it is:** A fallback environment name when you don't explicitly pass `--env` to scripts
  - **How to set it:** Simply add `CF_ENV=dev` to your `.env` file or export it in your shell

#### Example `.env` File

```bash
CONTENTFUL_SPACE_ID=abc123xyz456
CONTENTFUL_ENVIRONMENT=dev
CONTENTFUL_MANAGEMENT_TOKEN=CFPAT-your_token_here_keep_it_secret
CF_ENV=dev
```

### Option 2: Config Files

Create JSON files in the `config/` directory:

**`config/dev.json`**, **`config/qa.json`**, **`config/prod.json`**

```json
{
  "spaceId": "your_space_id",
  "environmentId": "dev",
  "managementToken": "your_management_token"
}
```

⚠️ **Security Tip:** Never commit real tokens! Use placeholders in config files and rely on environment variables or CI secrets for production.

---

## 📥 Installation

```bash
npm install
```

That's it! You're ready to migrate. 🎉

---

## 🏃 Running Migrations

### Using Environment Variables

Perfect for quick local runs:

```bash
export CONTENTFUL_SPACE_ID=your_space_id
export CONTENTFUL_MANAGEMENT_TOKEN=your_management_token
export CONTENTFUL_ENVIRONMENT=dev
npm run migrate
```

### Using Config Files

Target specific environments with npm scripts:

```bash
npm run migrate:dev    # 🛠️  Dev environment
npm run migrate:qa     # 🧪 QA environment
npm run migrate:prod   # 🚀 Production environment
```

### 🌵 Dry Run Mode

Want to see what will happen **without making changes**? Use dry-run mode:

```bash
npm run migrate:dry

# Or target a specific environment
node scripts/run-migrations.js --env dev --dry
```

Perfect for CI checks and pre-deployment verification! ✅

---

## ✏️ Creating New Migrations

Want to add a new field or modify your content model? Here's how:

### Step 1: Create a New Migration File

Add a file in `migrations/` with a predictable, ordered name:

```
migrations/20260206_0004-add-author-field.js
           ^^^^^^^^ ^^^^ ^^^^^^^^^^^^^^^^^
           Date     Seq  Description
```

### Step 2: Write Your Migration

Export a function that uses the [Contentful Migration API](https://github.com/contentful/contentful-migration):

```js
module.exports = function (migration) {
  const article = migration.editContentType("article");

  article
    .createField("author")
    .name("Author")
    .type("Symbol")
    .required(false)
    .validations([{ size: { max: 100 } }]);

  article.changeFieldControl("author", "builtin", "singleLine", {
    helpText: "Article author name",
  });
};

// 🔒 Add idempotency check (optional but recommended!)
module.exports.meta = {
  id: "20260206_0004-add-author-field",
  description: "Adds author field to article",
  check: async ({ environment }) => {
    try {
      const ct = await environment.getContentType("article");
      return Boolean(ct?.fields?.some((f) => f.id === "author"));
    } catch {
      return false;
    }
  },
};
```

### Step 3: Apply It

```bash
npm run migrate:dev
```

The runner will:

1. ✅ Skip already-applied migrations
2. 🚀 Apply your new migration
3. 🎉 Celebrate success!

### Pro Tips 💡

- **One change per file** — keeps migrations atomic and easy to review
- **Test in dev first** — always validate before promoting to prod
- **Use semantic names** — `add-author-field` is better than `migration-4`
- **Add idempotency checks** — prevents re-applying migrations accidentally

---

## 🧪 Testing Locally

Run the test harness to validate everything works **without touching Contentful**:

```bash
npm run test:migrations
```

This will check:

- ✅ Config resolution for `dev`
- ✅ Migration file ordering
- ✅ Dry-run behavior
- ✅ Idempotency checks

For end-to-end testing with real Contentful APIs, provide valid credentials and run:

```bash
npm run migrate:dev
```

---

## 🚢 Promoting Between Environments

We offer **two promotion strategies**: traditional migration-based and modern alias-based.

### Strategy 1: Traditional Migration Promotion (Safe & Simple)

Perfect for small teams or when downtime is acceptable.

#### Dry-Run First (Always!)

```bash
node scripts/promote-env.js --from dev --to master --dry
```

This shows what will happen without making changes. Safety first! 🛡️

#### Apply the Promotion

```bash
npm run promote:dev:master

# Or use the script directly:
node scripts/promote-env.js --from dev --to master
```

#### How It Works

The promotion script:

1. 🔍 Checks which migrations are applied in the **source** environment
2. 🎯 Identifies missing migrations in the **target** environment
3. 🚀 Applies only the missing ones to the target
4. 🎉 Skips everything that's already there (idempotent!)

### Strategy 2: ⭐ Hybrid Promotion with Aliasing (Recommended!)

**Zero-downtime deployments with instant rollback capability.**

#### Step 1: Develop and Test

```bash
# Run migrations on dev
npm run migrate:dev

# Test thoroughly!
```

#### Step 2: Create Production Candidate

```bash
# Create a new versioned environment with migrations applied
npm run promote:alias:new -- --from dev --alias master-next

# This:
# 1. Clones the current master environment
# 2. Applies all pending migrations
# 3. Creates "master-next" ready for production
```

#### Step 3: Smoke Test (Optional but Recommended)

Test the `master-next` environment before switching production:

```bash
# Point your app to master-next temporarily
# Run smoke tests, check content model
```

#### Step 4: Promote (Instant!)

```bash
# Switch the master alias to point to master-next (instant!)
npm run promote:alias -- --from master-next --alias master

# ✨ Production updated in ~1 second with zero downtime!
```

#### Step 5: Rollback if Needed

```bash
# If something goes wrong, instant rollback:
npm run alias:rollback -- --alias master --target master-v1

# ⏪ Back to previous state in ~1 second!
```

### Dry Run Mode

Always preview before promoting:

```bash
npm run promote:alias:dry -- --from dev --alias master --new
```

### Which Strategy Should I Use?

| Use Case                   | Strategy          | Command                      |
| -------------------------- | ----------------- | ---------------------------- |
| Small team, simple changes | Traditional       | `npm run promote:dev:master` |
| Production with SLAs       | Hybrid + Aliasing | `npm run promote:alias:new`  |
| Need instant rollback      | Hybrid + Aliasing | `npm run promote:alias:new`  |
| Quick experiment           | Traditional       | `npm run promote:dev:master` |
| High-traffic site          | Hybrid + Aliasing | `npm run promote:alias:new`  |

### Pro Tip 💡

If your `.env` sets `CONTENTFUL_ENVIRONMENT`, it might override the target. Use an inline override:

```bash
CONTENTFUL_ENVIRONMENT=master node scripts/promote-env.js --from dev --to master
```

## 🛠️ Environment Management

### List All Environments

```bash
npm run env:list
```

Shows all environments and their current aliases.

### Clone an Environment

```bash
# Clone dev to create a backup
npm run env:clone -- --source dev --target dev-backup

# Clone master to create QA environment
npm run env:clone -- --source master --target qa-$(date +%Y%m%d)
```

### Delete an Environment

```bash
# Delete old environment
node scripts/clone-environment.js --delete --env dev-old

# Force delete protected environment (use with caution!)
node scripts/clone-environment.js --delete --env master --force
```

---

## 🎯 Complete Workflow Example

Here's a real-world example of the full hybrid workflow:

```bash
# 1️⃣ Developer creates migration
cat > migrations/20260206_0005-add-featured-flag.js << 'EOF'
module.exports = function (migration) {
  const article = migration.editContentType('article');
  article.createField('featured')
    .name('Featured')
    .type('Boolean')
    .required(false);
};
EOF

# 2️⃣ Test on dev
npm run migrate:dev

# 3️⃣ QA validates
# (manual testing on dev environment)

# 4️⃣ List current environments to understand state
npm run env:list

# 5️⃣ Create production candidate with migrations
npm run promote:alias:new -- --from dev --alias master-next

# 6️⃣ Smoke test master-next
# (test with actual data before going live)

# 7️⃣ Deploy to production (instant!)
npm run promote:alias -- --from master-next --alias master

# 8️⃣ If issues arise, instant rollback
# npm run alias:rollback -- --alias master --target master-v1
```

### What About Content (Entries)?

This framework migrates **structure only** (content types, fields, validations). To move entries and assets, use Contentful's CLI:

```bash
# Export from dev
contentful space export \
  --space-id YOUR_SPACE \
  --environment-id dev \
  --content-file dev-export.json \
  --skip-content-model

# Import to master
contentful space import \
  --space-id YOUR_SPACE \
  --environment-id master \
  --content-file dev-export.json
```

---

## 🤖 CI/CD Integration

Integrate migrations into your deployment pipeline with ease:

### GitHub Actions Example

```yaml
name: Deploy Content Model

on:
  push:
    branches: [main]

jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Setup Node
        uses: actions/setup-node@v3
        with:
          node-version: "18"

      - name: Install dependencies
        run: npm install

      - name: Run migrations (QA)
        env:
          CONTENTFUL_SPACE_ID: ${{ secrets.CONTENTFUL_SPACE_ID }}
          CONTENTFUL_MANAGEMENT_TOKEN: ${{ secrets.CONTENTFUL_MANAGEMENT_TOKEN }}
          CONTENTFUL_ENVIRONMENT: qa
        run: npm run migrate

      - name: Run migrations (Prod)
        if: github.ref == 'refs/heads/main'
        env:
          CONTENTFUL_SPACE_ID: ${{ secrets.CONTENTFUL_SPACE_ID }}
          CONTENTFUL_MANAGEMENT_TOKEN: ${{ secrets.CONTENTFUL_MANAGEMENT_TOKEN }}
          CONTENTFUL_ENVIRONMENT: master
        run: npm run migrate
```

### GitLab CI Example

```yaml
stages:
  - migrate

migrate:qa:
  stage: migrate
  script:
    - npm install
    - npm run migrate:qa
  only:
    - develop

migrate:prod:
  stage: migrate
  script:
    - npm install
    - CONTENTFUL_ENVIRONMENT=master npm run migrate:prod
  only:
    - main
```

### Key Points 🔑

- Store tokens in CI secrets (**never** commit them!)
- Use dry-run in PR checks for validation
- Fail-fast on errors — migrations log each step clearly

---

## 💎 Best Practices

### Migration Files

- 📝 **Small & focused** — one structural change per migration
- 📆 **Predictable naming** — `YYYYMMDD_index-description.js` for natural ordering
- 🚫 **Structure only** — no content operations (entries/assets)
- 💬 **Add comments** — explain the "why" in each file
- 🔒 **Always include `meta.check`** — prevents accidental re-application

### Development Workflow (Hybrid Strategy)

1. 🛠️ **Create migration** in `dev` environment
2. 🧪 **Test thoroughly** — run multiple times to verify idempotency
3. 📋 **Create versioned environment** — use `promote:alias:new`
4. ✅ **Smoke test** — validate on versioned environment
5. 🚀 **Switch alias** — instant zero-downtime promotion
6. ⏪ **Keep rollback ready** — know the previous environment ID

### Traditional Workflow (Simpler but slower)

1. 🛠️ **Create migration** in `dev` environment
2. 🧪 **Test thoroughly** — run multiple times to verify idempotency
3. 🚀 **Promote to QA** — use the promotion script
4. ✅ **Validate in QA** — smoke test your content model changes
5. 🎉 **Ship to production** — promote to `master` with confidence

### Security

- 🔐 Never commit real tokens
- 🌍 Use environment variables or CI secrets
- 🔄 Rotate tokens periodically
- 👀 Review config files before committing

---

## 🎯 What's Included (POC)

This repository includes three sample migrations that create a complete **Article** content type:

### Migration 1: Create Article Content Type

**`20260204_0001-create-article.js`**

Creates the base `article` content type with:

- 📝 **title** (Symbol, required, 5-120 chars)
- 📄 **body** (RichText)
- 🔗 **related** (Array of Article links, max 5)
- 🎨 Editor controls and display field configuration

### Migration 2: Add Summary Field

**`20260204_0002-add-summary-to-article.js`**

Extends article with:

- 📋 **summary** (Text, optional, max 500 chars)
- 🖊️ Multiple line editor control

### Migration 3: Add Slug, Date & Tags

**`20260206_0003-extend-article.js`**

Further extends article with:

- 🔖 **slug** (Symbol, required, unique, lowercase/numbers/hyphens)
- 📅 **publishedAt** (Date, optional)
- 🏷️ **tags** (Array of symbols, max 10)
- ⚙️ Specialized editor controls (slug editor, date picker, tag editor)

### The Result

A production-ready Article content type with:

- ✅ Full validation rules
- ✅ Custom editor controls
- ✅ Relationship fields
- ✅ SEO-friendly slugs
- ✅ Metadata fields

Run all three migrations:

```bash
npm run migrate:dev
```

---

## 🆘 Troubleshooting

### "Missing credentials"

❌ **Problem:** The runner can't find your space ID or token  
✅ **Solution:** Set environment variables or add `config/<env>.json` with valid credentials

### "Content type already exists"

❌ **Problem:** Migration tries to create something that's already there  
✅ **Solution:** Add a `meta.check` function to skip if already applied, or change to `editContentType`

### "Network/permissions errors"

❌ **Problem:** Can't connect to Contentful or token lacks permissions  
✅ **Solution:**

- Verify your management token has **write access** to the environment
- Check your internet connection
- Ensure the space ID and environment ID are correct

### "Migration runs but changes don't appear"

❌ **Problem:** Targeting the wrong environment  
✅ **Solution:**

- Check if `CONTENTFUL_ENVIRONMENT` in `.env` is overriding your `--env` flag
- Use inline override: `CONTENTFUL_ENVIRONMENT=master npm run migrate:prod`
- Verify you're looking at the correct environment in the Contentful UI

### "Idempotency check failing"

❌ **Problem:** `meta.check` logic isn't working correctly  
✅ **Solution:**

- Test your check function in isolation
- Ensure you're checking for the correct field IDs
- Wrap in try/catch to handle missing content types gracefully

### Still stuck? 🤔

- Check the [Contentful Migration API docs](https://github.com/contentful/contentful-migration)
- Review migration logs — they show each step clearly
- Run with `--dry` flag to see what would happen without making changes

---

## 📚 Additional Resources

- 📖 [Contentful Migration API Reference](https://github.com/contentful/contentful-migration)
- 🔧 [Contentful Management API](https://www.contentful.com/developers/docs/references/content-management-api/)
- 🌐 [Contentful CLI](https://github.com/contentful/contentful-cli)
- 💡 [Content Model Best Practices](https://www.contentful.com/help/content-modeling-basics/)
- 🔗 [Environment Aliases Guide](https://www.contentful.com/developers/docs/concepts/environment-aliases/)
- 📚 **[Complete Migration Methods Comparison](docs/MIGRATION_METHODS.md)** ⭐

---

## 📋 Available NPM Scripts

| Script                       | Description                        |
| ---------------------------- | ---------------------------------- |
| `npm run migrate`            | Run migrations (uses env vars)     |
| `npm run migrate:dev`        | Run migrations on dev              |
| `npm run migrate:qa`         | Run migrations on QA               |
| `npm run migrate:prod`       | Run migrations on prod             |
| `npm run migrate:dry`        | Dry run (preview changes)          |
| `npm run test:migrations`    | Test locally without API calls     |
| `npm run promote:dev:master` | Traditional promotion (migrations) |
| `npm run promote:alias`      | Hybrid promotion (alias switch)    |
| `npm run promote:alias:new`  | Create versioned env + promote     |
| `npm run promote:alias:dry`  | Dry run alias promotion            |
| `npm run alias:rollback`     | Rollback alias to previous env     |
| `npm run env:clone`          | Clone an environment               |
| `npm run env:list`           | List all environments + aliases    |

---

## 🎉 You're All Set!

Your Contentful migration framework is ready to rock. Here's your quick start:

```bash
# 1. Install dependencies
npm install

# 2. Configure credentials
cp .env.example .env
# Edit .env with your space ID and token

# 3. Test locally (no API calls)
npm run test:migrations

# 4. Run migrations in dev
npm run migrate:dev

# 5. Traditional promotion
npm run promote:dev:master

# OR: Hybrid promotion (recommended for production!)
npm run promote:alias:new -- --from dev --alias master
```

### 📖 Next Steps

1. **Read the comparison**: [docs/MIGRATION_METHODS.md](docs/MIGRATION_METHODS.md)
2. **Choose your strategy**: Traditional (simple) or Hybrid (zero-downtime)
3. **Set up CI/CD**: Automate your deployments
4. **Create your first migration**: Follow the examples in `migrations/`

**Happy migrating!** 🚀✨

---

<div align="center">

Made with ❤️ for content teams who ship fast

</div>
