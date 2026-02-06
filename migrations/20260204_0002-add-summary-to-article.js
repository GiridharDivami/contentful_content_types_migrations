// Migration: Add summary field to Article
/**
 * Adds a non-required Text field `summary` to `article` with max length 500
 * and configures editor control to multiple line.
 */

module.exports = function (migration) {
  const ct = migration.editContentType("article");
  ct.createField("summary")
    .name("Summary")
    .type("Text")
    .required(false)
    .validations([{ size: { max: 500 } }]);
  ct.changeFieldControl("summary", "builtin", "multipleLine");
};

module.exports.meta = {
  id: "20260204_0002-add-summary-to-article",
  description: "Adds summary field to article",
  check: async ({ environment }) => {
    try {
      const ct = await environment.getContentType("article");
      return Boolean(ct?.fields?.some((f) => f.id === "summary"));
    } catch {
      return false;
    }
  },
};
