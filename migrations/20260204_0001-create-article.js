// Migration: Create Article content type with fields and editor interface
/**
 * This migration creates a content type `article` with:
 * - title: short text (Symbol), required with length validation
 * - body: RichText
 * - related: Array of references to other articles, max 5
 * It also sets displayField and basic editor controls.
 */

module.exports = function (migration) {
  const article = migration
    .createContentType("article")
    .name("Article")
    .description("Article content type")
    .displayField("title");

  article
    .createField("title")
    .name("Title")
    .type("Symbol")
    .required(true)
    .validations([
      { size: { min: 5, max: 120 } },
      {
        regexp: { pattern: "^\\S.*", flags: "" },
        message: "Title must start with a non-space character",
      },
    ]);

  article.createField("body").name("Body").type("RichText").required(false);

  // Array of references to other Articles
  article
    .createField("related")
    .name("Related Articles")
    .type("Array")
    .items({
      type: "Link",
      linkType: "Entry",
      validations: [{ linkContentType: ["article"] }],
    })
    .required(false)
    .validations([{ size: { max: 5 } }]);

  // Basic editor interface configuration
  // Note: changeFieldControl is supported by contentful-migration editor interface helpers
  article.changeFieldControl("title", "builtin", "singleLine", {
    helpText: "Short, descriptive title",
  });
  article.changeFieldControl("body", "builtin", "richTextEditor", {
    helpText: "Main article content",
  });
  article.changeFieldControl("related", "builtin", "entryLinksEditor", {
    helpText: "Select up to 5 related articles",
  });
};

// Optional metadata for the runner to enable idempotency checks
module.exports.meta = {
  id: "20260204_0001-create-article",
  description: "Creates Article content type with fields and editor config",
  /**
   * Returns true if migration is already applied (skip), else false.
   * Checks existence of content type `article`.
   */
  check: async ({ environment }) => {
    try {
      await environment.getContentType("article");
      return true;
    } catch (e) {
      return false;
    }
  },
};
