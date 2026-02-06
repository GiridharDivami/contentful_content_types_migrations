#!/usr/bin/env node

/**
 * Migration: Add metadata and SEO fields to Article
 *
 * This migration extends the Article content type with:
 * - Author name field
 * - Featured image reference
 * - Meta description for SEO
 * - Category field
 * - Reading time estimate
 * - Publication status
 */

module.exports = function (migration) {
  const article = migration.editContentType("article");

  // Author field
  article
    .createField("author")
    .name("Author")
    .type("Symbol")
    .required(false)
    .validations([
      {
        size: { min: 2, max: 100 },
      },
    ]);

  article.changeFieldControl("author", "builtin", "singleLine", {
    helpText: "Name of the article author",
  });

  // Featured Image (link to Asset)
  article
    .createField("featuredImage")
    .name("Featured Image")
    .type("Link")
    .linkType("Asset")
    .required(false)
    .validations([
      {
        linkMimetypeGroup: ["image"],
      },
    ]);

  article.changeFieldControl("featuredImage", "builtin", "assetLinkEditor", {
    helpText: "Main image for the article",
    showLinkEntityAction: true,
    showCreateEntityAction: true,
  });

  // Meta Description for SEO
  article
    .createField("metaDescription")
    .name("Meta Description")
    .type("Text")
    .required(false)
    .validations([
      {
        size: { max: 160 },
      },
    ]);

  article.changeFieldControl("metaDescription", "builtin", "multipleLine", {
    helpText: "SEO meta description (max 160 characters)",
  });

  // Category
  article
    .createField("category")
    .name("Category")
    .type("Symbol")
    .required(false)
    .validations([
      {
        in: [
          "Technology",
          "Business",
          "Lifestyle",
          "Travel",
          "Food",
          "Health",
          "Entertainment",
          "Sports",
          "Science",
          "Other",
        ],
      },
    ]);

  article.changeFieldControl("category", "builtin", "dropdown", {
    helpText: "Article category",
  });

  // Reading Time (in minutes)
  article
    .createField("readingTime")
    .name("Reading Time")
    .type("Integer")
    .required(false)
    .validations([
      {
        range: { min: 1, max: 120 },
      },
    ]);

  article.changeFieldControl("readingTime", "builtin", "numberEditor", {
    helpText: "Estimated reading time in minutes",
  });

  // Publication Status
  article
    .createField("status")
    .name("Publication Status")
    .type("Symbol")
    .required(true)
    .validations([
      {
        in: ["draft", "in-review", "published", "archived"],
      },
    ]);

  article.changeFieldControl("status", "builtin", "dropdown", {
    helpText: "Current publication status of the article",
  });

  // Set default value for status
  article.editField("status").defaultValue({
    "en-US": "draft",
  });
};

/**
 * Idempotency check - skip if fields already exist
 */
module.exports.meta = {
  id: "20260206_0004-add-article-metadata",
  description:
    "Adds author, featured image, meta description, category, reading time, and status fields to article",
  check: async ({ environment }) => {
    try {
      const contentType = await environment.getContentType("article");
      const fields = contentType.fields || [];

      // Check if all new fields exist
      const fieldIds = fields.map((f) => f.id);
      const requiredFields = [
        "author",
        "featuredImage",
        "metaDescription",
        "category",
        "readingTime",
        "status",
      ];

      const allExist = requiredFields.every((fieldId) =>
        fieldIds.includes(fieldId),
      );

      if (allExist) {
        console.log(
          "  ✓ All metadata fields already exist, skipping migration",
        );
        return true;
      }

      return false;
    } catch (error) {
      // Content type doesn't exist or error accessing it
      console.log(
        "  ℹ Article content type not found or error checking fields",
      );
      return false;
    }
  },
};
