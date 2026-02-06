# 📚 Contentful Migration Methods: Complete Guide

## Overview

This document explains all available methods for managing Contentful content model changes and promoting them across environments. We'll cover the pros, cons, and use cases for each approach, then explain **why we chose our hybrid method**.

---

## 🔧 Method Comparison

| Method                   | Speed       | Rollback     | Automation | Zero-Downtime | Version Control | Best For              |
| ------------------------ | ----------- | ------------ | ---------- | ------------- | --------------- | --------------------- |
| **Migration Scripts**    | ⚡ Slow     | ⚠️ Complex   | ✅ Yes     | ❌ No         | ✅ Yes          | Production stability  |
| **Environment Aliasing** | 🚀 Instant  | ✅ Instant   | ✅ Yes     | ✅ Yes        | ❌ No\*         | Zero-downtime deploys |
| **Merge Environments**   | ⚡ Slow     | ⚠️ Difficult | ⚠️ Partial | ❌ No         | ⚠️ Partial      | Schema reconciliation |
| **Export/Import**        | ⚡ Moderate | ❌ No        | ⚠️ Manual  | ❌ No         | ✅ Yes          | Backup/restore        |
| **Environment Cloning**  | ⚡ Slow     | ❌ No        | ✅ Yes     | ❌ No         | ❌ No           | Testing/staging       |
| **Manual UI Changes**    | 🐌 Varies   | ❌ No        | ❌ No      | ❌ No         | ❌ No           | Quick experiments     |
| **⭐ Hybrid (Ours)**     | 🚀 Instant  | ✅ Instant   | ✅ Yes     | ✅ Yes        | ✅ Yes          | Enterprise production |

_\*Aliasing alone doesn't version control schema changes, but combined with migrations it does_

---

## 1️⃣ Migration-based (Code-driven)

### How It Works

Write migration scripts using the `contentful-migration` library, version control them, and execute them sequentially against each environment.

```javascript
// migrations/20260204_0001-create-article.js
module.exports = function (migration) {
  const article = migration
    .createContentType("article")
    .name("Article")
    .displayField("title");

  article.createField("title").name("Title").type("Symbol").required(true);
};

module.exports.meta = {
  check: async (client) => {
    try {
      await client.getContentType("article");
      return true; // Already exists, skip
    } catch {
      return false; // Doesn't exist, run migration
    }
  },
};
```

### Pros ✅

- **Version controlled**: All changes in Git
- **Repeatable**: Same code = same result
- **Idempotent**: Safe to run multiple times
- **Testable**: Can test locally before production
- **Auditable**: Clear history of who changed what and when
- **Automated CI/CD**: Easy to integrate into pipelines

### Cons ❌

- **Slow execution**: Runs sequentially, can take minutes
- **No instant rollback**: Must write reverse migrations
- **Downtime risk**: Schema changes during migration execution
- **Complex rollbacks**: Need to write "down" migrations or revert commits

### Best For

- Production environments requiring stability
- Teams needing audit trails
- Complex schema changes requiring testing
- Multi-developer teams with code review processes

### Example Workflow

```bash
# 1. Develop locally
npm run migrate:dev

# 2. Test in QA
npm run migrate:qa

# 3. Promote to production
npm run migrate:prod
```

---

## 2️⃣ Environment Aliasing

### How It Works

Create environment aliases (e.g., `master` alias) that point to specific environments. Switch the alias pointer to instantly "promote" changes.

```
Environments:
  - dev-v1 (old production)
  - dev-v2 (new changes)

Aliases:
  - master → dev-v1

Action: Update alias
  - master → dev-v2 ✨ (instant switch!)
```

### Pros ✅

- **Instant deployment**: Switch takes ~1 second
- **Instant rollback**: Switch alias back to previous environment
- **Zero downtime**: No schema execution during switch
- **Safe testing**: Test on actual environment before promotion
- **A/B testing**: Can switch between versions easily

### Cons ❌

- **No version control** (for schema itself): Changes exist only in Contentful
- **Environment proliferation**: Can accumulate many environments
- **Requires cleanup**: Old environments must be deleted manually
- **Initial setup**: Requires understanding of aliasing concepts
- **Limited by plan**: Some Contentful plans limit environments

### Best For

- High-traffic production sites requiring zero downtime
- Teams needing instant rollback capability
- Blue-green deployment strategies
- Applications with frequent releases

### Example Workflow

```bash
# 1. Create new versioned environment from current master
contentful space environment create --environment-id dev-v2 --source master

# 2. Apply migrations to new environment
CONTENTFUL_ENVIRONMENT=dev-v2 npm run migrate

# 3. Test thoroughly on dev-v2

# 4. Switch master alias to dev-v2 (instant!)
node scripts/promote-with-alias.js --from dev-v2 --alias master

# 5. If issues occur, instant rollback
node scripts/promote-with-alias.js --from dev-v1 --alias master
```

---

## 3️⃣ Environment Merge

### How It Works

Contentful compares two environments and generates migration scripts to reconcile differences. Available via UI or API.

### Pros ✅

- **Auto-generates migrations**: Contentful writes the code
- **Visual diff**: See exactly what will change
- **Selective merging**: Choose which changes to apply
- **Good for drift**: Can fix environments that diverged

### Cons ❌

- **UI-dependent**: Requires manual interaction (unless automated via API)
- **Complex conflicts**: Manual resolution needed for conflicts
- **Limited control**: Can't customize generated migrations
- **Not fully automated**: Requires review step

### Best For

- Fixing environment drift
- Teams transitioning to migration-based workflow
- One-off schema reconciliation
- Discovering what changed between environments

### Example Workflow

1. Go to Contentful UI → Environments → Select source
2. Click "Merge environment"
3. Review diff and generated migrations
4. Apply merge

---

## 4️⃣ Export/Import

### How It Works

Export content models (and optionally entries/assets) from one space/environment and import to another.

```bash
# Export
contentful space export \
  --space-id abc123 \
  --environment-id dev \
  --export-dir ./exports

# Import
contentful space import \
  --space-id abc123 \
  --environment-id prod \
  --content-file ./exports/export.json
```

### Pros ✅

- **Flexible**: Can export/import selectively
- **Cross-space**: Works across different spaces
- **Backup/restore**: Great for disaster recovery
- **Portable**: JSON format, can edit before import

### Cons ❌

- **Manual process**: Not ideal for automation
- **Risk of data loss**: Can overwrite content if not careful
- **No idempotency**: Running twice can create duplicates
- **Large files**: Exports can be huge with content included
- **No incremental updates**: All-or-nothing approach

### Best For

- Disaster recovery and backups
- Moving content between spaces (staging → production spaces)
- One-time migrations from other CMSs
- Testing with production-like data

### Example Workflow

```bash
# Weekly backup
contentful space export --space-id abc123 --environment-id master

# Restore from backup
contentful space import --content-file backup-2026-02-01.json
```

---

## 5️⃣ Environment Cloning

### How It Works

Create an exact copy of an existing environment, including content model, entries, and assets.

```bash
contentful space environment create \
  --environment-id qa-testing \
  --source dev
```

### Pros ✅

- **Complete copy**: Everything duplicated (schema + content)
- **Safe testing**: Test on production-like data
- **Quick setup**: Instant staging environment
- **Isolated changes**: Doesn't affect source environment

### Cons ❌

- **Storage usage**: Counts against environment limits
- **Slow for large spaces**: Can take 10+ minutes
- **Not for promotion**: Creates new environment, doesn't update existing
- **Requires cleanup**: Old clones accumulate
- **Content duplication**: Entries are copied (can be unwanted)

### Best For

- Creating QA/staging environments
- Testing destructive changes safely
- Providing sandboxes for developers
- Debugging production issues with real data

### Example Workflow

```bash
# Create QA environment from production
contentful space environment create --environment-id qa-2026-02-06 --source master

# Test changes on QA
CONTENTFUL_ENVIRONMENT=qa-2026-02-06 npm run migrate

# If good, promote to master (via alias or migration)
```

---

## 6️⃣ Manual UI Changes

### How It Works

Make changes directly in the Contentful web app by clicking through the content model editor.

### Pros ✅

- **No coding**: Click and point interface
- **Visual**: See changes immediately
- **Quick experiments**: Fast for prototyping
- **No setup**: Just log in and go

### Cons ❌

- **No version control**: No Git history
- **Error-prone**: Easy to make mistakes
- **No automation**: Must repeat manually on each environment
- **No rollback**: Can't easily undo changes
- **Not scalable**: Impossible for large teams
- **No testing**: Changes go live immediately

### Best For

- **Never recommended for production** 🚫
- Quick prototypes or POCs
- Learning Contentful
- Emergency hotfixes (with extreme caution)

---

## ⭐ Our Chosen Method: Hybrid Migration + Aliasing

### Why This Is The Best Approach

We use a **hybrid strategy** that combines migration scripts with environment aliasing to get the best of both worlds.

### The Strategy

```
┌─────────────────────────────────────────────────────────────┐
│ 1. DEVELOP: Write migration scripts (version controlled)   │
│    └─ migrations/20260206_0003-extend-article.js           │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. TEST: Run migrations on dev environment                 │
│    └─ npm run migrate:dev                                  │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. VALIDATE: QA testing on dev environment                 │
│    └─ Test thoroughly before promotion                     │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. PREPARE: Create new versioned environment from master   │
│    └─ Clones current prod, applies migrations              │
│    └─ npm run promote:alias:new -- --from master --alias   │
│       master-next                                           │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. PROMOTE: Switch production alias (instant, zero-down)   │
│    └─ master alias → new environment (1 second!)           │
│    └─ npm run promote:alias -- --from master-v2 --alias    │
│       master                                                │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ 6. ROLLBACK: If issues, instant switch back                │
│    └─ master alias → previous environment                  │
│    └─ npm run alias:rollback -- --alias master --target    │
│       master-v1                                             │
└─────────────────────────────────────────────────────────────┘
```

### Why This Wins

| Requirement               | How We Solve It                                             |
| ------------------------- | ----------------------------------------------------------- |
| ✅ **Version Control**    | Migration scripts in Git                                    |
| ✅ **Zero Downtime**      | Alias switching is instant                                  |
| ✅ **Instant Rollback**   | Switch alias back to previous environment                   |
| ✅ **Safe Testing**       | Test migrations on versioned environments before production |
| ✅ **Automation**         | Fully scriptable, CI/CD friendly                            |
| ✅ **Audit Trail**        | Git commits + Contentful activity log                       |
| ✅ **Team Collaboration** | Code review process for migrations                          |
| ✅ **Idempotency**        | Migrations check before running                             |
| ✅ **Scalability**        | Works for small and large teams                             |

### Real-World Example

**Scenario**: Add a new `category` field to `article` content type

```bash
# Day 1: Developer writes migration
cat > migrations/20260206_0004-add-category.js << 'EOF'
module.exports = function (migration) {
  const article = migration.editContentType('article');
  article.createField('category')
    .name('Category')
    .type('Symbol')
    .required(false);
};
EOF

# Day 1: Test on dev
npm run migrate:dev

# Day 2: QA validates on dev environment
# QA Team: ✅ Looks good!

# Day 2: Create new prod candidate
npm run promote:alias:new -- --from dev --alias master-next

# Day 2: Smoke test on master-next
# Tests pass ✅

# Day 2: Promote to production (instant!)
npm run promote:alias -- --from master-next --alias master
# Users see changes immediately with zero downtime!

# If something went wrong:
npm run alias:rollback -- --alias master --target master-v1
# Back to previous state in 1 second!
```

### Cost-Benefit Analysis

| Method            | Setup Cost | Maintenance | Runtime     | Confidence |
| ----------------- | ---------- | ----------- | ----------- | ---------- |
| Migration only    | Low        | Low         | Slow        | Medium     |
| Aliasing only     | Medium     | Medium      | Instant     | Low        |
| **Hybrid (Ours)** | **High**   | **Medium**  | **Instant** | **High**   |

**Initial investment is higher, but long-term benefits are massive**:

- Reduced incidents from instant rollback
- Faster deployments from zero downtime
- Higher confidence from thorough testing
- Better collaboration from code review

---

## 🎯 Decision Matrix: Which Method Should YOU Use?

### Use **Migration Scripts Only** If:

- [ ] You have simple schema changes
- [ ] Downtime is acceptable
- [ ] You have a small team
- [ ] Budget doesn't allow many environments

### Use **Environment Aliasing Only** If:

- [ ] Your schema rarely changes
- [ ] You only need content updates
- [ ] You have unlimited environment budget
- [ ] You don't need version control

### Use **Hybrid (Like Us!)** If:

- [x] You need zero-downtime deployments
- [x] You want instant rollback capability
- [x] You have a team > 2 developers
- [x] You ship changes frequently (weekly+)
- [x] You need audit trails and code review
- [x] You have production SLAs to meet

### Use **Export/Import** If:

- [ ] You're doing one-time migrations
- [ ] You need disaster recovery
- [ ] You're moving between spaces

### Use **Manual UI** If:

- [ ] You're prototyping quickly
- [ ] You're learning Contentful
- [ ] **Never for production! 🚫**

---

## 📖 Further Reading

- [Contentful Migration Documentation](https://www.contentful.com/developers/docs/tutorials/cli/scripting-migrations/)
- [Environment Aliases Guide](https://www.contentful.com/developers/docs/concepts/environment-aliases/)
- [Blue-Green Deployment Pattern](https://martinfowler.com/bliki/BlueGreenDeployment.html)
- [Our Implementation: `scripts/promote-with-alias.js`](../scripts/promote-with-alias.js)

---

## 🤝 Contributing

Have feedback on this approach? Open an issue or PR! We'd love to hear how you're managing migrations.

---

**Last Updated**: February 6, 2026  
**Status**: Production-ready ✅
