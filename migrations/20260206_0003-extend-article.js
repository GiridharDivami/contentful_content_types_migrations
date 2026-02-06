// Migration: Extend Article with slug, publishedAt, and tags
/**
 * Adds:
 * - slug (Symbol, required, unique, regexp validation)
 * - publishedAt (Date)
 * - tags (Array of Symbol, up to 10)
 * Updates editor controls for new fields.
 */

module.exports = function (migration) {
  const ct = migration.editContentType("article");

  ct.createField("slug")
    .name("Slug")
    .type("Symbol")
    .required(true)
    .validations([
      { unique: true },
      { size: { min: 3, max: 100 } },
      {
        regexp: { pattern: "^[a-z0-9-]+$", flags: "" },
        message: "Use lowercase letters, numbers, and hyphens only",
      },
    ]);

  ct.changeFieldControl("slug", "builtin", "slugEditor", {
    helpText: "Auto-generated or set manually; must be unique",
  });

  ct.createField("publishedAt")
    .name("Published At")
    .type("Date")
    .required(false);

  ct.changeFieldControl("publishedAt", "builtin", "datePicker", {
    helpText: "Optional publication date/time",
  });

  ct.createField("tags")
    .name("Tags")
    .type("Array")
    .items({ type: "Symbol" })
    .required(false)
    .validations([{ size: { max: 10 } }]);

  ct.changeFieldControl("tags", "builtin", "tagEditor", {
    helpText: "Add up to 10 tags",
  });
};

module.exports.meta = {
  id: "20260206_0003-extend-article",
  description:
    "Adds slug, publishedAt, and tags to article with editor controls",
  check: async ({ environment }) => {
    try {
      const ct = await environment.getContentType("article");
      const hasSlug = ct?.fields?.some((f) => f.id === "slug");
      const hasPublishedAt = ct?.fields?.some((f) => f.id === "publishedAt");
      const hasTags = ct?.fields?.some((f) => f.id === "tags");
      return Boolean(hasSlug && hasPublishedAt && hasTags);
    } catch {
      return false;
    }
  },
};
