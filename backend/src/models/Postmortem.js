
const mongoose = require("mongoose");

const postmortemSchema = new mongoose.Schema(
  {
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Incident",
      required: true,
      immutable: true,
      unique: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
      immutable: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    impact: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    rootCause: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    contributingFactors: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: "",
    },
    resolution: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    lessonsLearned: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: "",
    },
    status: {
      type: String,
      enum: ["draft", "in_review", "published"],
      default: "draft",
      required: true,
    },
    publishedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

postmortemSchema.index({ ownerId: 1, createdAt: -1 });
postmortemSchema.index({ serviceId: 1, createdAt: -1 });

module.exports = mongoose.model("Postmortem", postmortemSchema);