const Joi = require("joi");
const mongoose = require("mongoose");

// ObjectId validation
const objectIdSchema = Joi.string().custom((value, helpers) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    return helpers.error("any.invalid");
  }
  return value;
}, "ObjectId Validation");

// Mixed data schema
const sectionDataSchema = Joi.any().default({});

// Domain validation schema
const domainSchema = Joi.string()
  .trim()
  .pattern(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/)
  .allow("")
  .optional()
  .messages({
    "string.pattern.base": "Invalid domain format. Example: example.com",
  });

// Scripts validation schema
const scriptsSchema = Joi.alternatives()
  .try(
    Joi.object({
      head: Joi.string().trim().allow("").optional(),
      bodyStart: Joi.string().trim().allow("").optional(),
      bodyEnd: Joi.string().trim().allow("").optional(),
    }),
    Joi.string().allow("")
  )
  .optional();

const createProjectSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).required(),
  slug: Joi.string()
    .trim()
    .min(1)
    .max(50)
    .pattern(/^[a-z0-9-]+$/)
    .required()
    .messages({
      "string.pattern.base":
        "Slug can only contain lowercase letters, numbers, and hyphens",
    }),
  description: Joi.string().trim().max(500).allow("").optional(),
  domain: domainSchema,
  scripts: scriptsSchema,
});

const updateProjectSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).optional(),
  slug: Joi.string()
    .trim()
    .min(1)
    .max(50)
    .pattern(/^[a-z0-9-]+$/)
    .optional(),
  description: Joi.string().trim().max(500).allow("").optional(),
  domain: domainSchema,
  scripts: scriptsSchema,
});

const addSectionSchema = Joi.object({
  template: objectIdSchema.required().messages({
    "any.invalid": "Template must be a valid ObjectId",
  }),
  title: Joi.string().trim().max(100).allow("").optional(),
  data: sectionDataSchema,
});

const updateSectionSchema = Joi.object({
  title: Joi.string().trim().max(100).allow("").optional(),
  isActive: Joi.boolean().optional(),
  data: sectionDataSchema,
});

const reorderSectionsSchema = Joi.object({
  order: Joi.array().items(Joi.string().hex().length(24)).required(),
});

module.exports = {
  createProjectSchema,
  updateProjectSchema,
  addSectionSchema,
  updateSectionSchema,
  reorderSectionsSchema,
};
