const mongoose = require("mongoose");
const { Schema, model } = mongoose;

const SectionSchema = new Schema(
  {
    _id: {
      type: Schema.Types.ObjectId,
      auto: true,
    },

    template: {
      type: Schema.Types.ObjectId,
      ref: "SectionTemplate",
      required: true,
    },

    title: {
      type: String,
      trim: true,
    },

    order: {
      type: Number,
      default: 0,
    },

    data: {
      type: Schema.Types.Mixed,
      default: {},
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: true }
);

const ImageSchema = new Schema(
  {
    url: { type: String, trim: true },
  },
  { _id: false }
);

const ProjectSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    image: {
      type: ImageSchema,
      default: null,
    },

    sections: [SectionSchema],

    domain: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },

    scripts: {
      head: {
        type: String,
        trim: true,
        default: "",
      },
      bodyStart: {
        type: String,
        trim: true,
        default: "",
      },
      bodyEnd: {
        type: String,
        trim: true,
        default: "",
      },
    },

    isPublished: {
      type: Boolean,
      default: false,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
  },
  { timestamps: true }
);

module.exports = model("Project", ProjectSchema);
