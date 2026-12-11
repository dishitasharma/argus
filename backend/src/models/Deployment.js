const mongoose = require("mongoose");

const deploymentSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    initiatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    version: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    environment: {
      type: String,
      enum: ["development", "staging", "production"],
      required: true,
    },
    status: {
      type: String,
      enum: ["planned", "in_progress", "succeeded", "failed", "cancelled"],
      default: "planned",
    },
    releaseNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    commitSha: {
      type: String,
      trim: true,
      maxlength: 64,
    },
    startedAt: Date,
    finishedAt: Date,
  },
  {
    timestamps: true,
  }
);

deploymentSchema.index({ serviceId: 1, createdAt: -1 });
deploymentSchema.index({ ownerId: 1, createdAt: -1 });
deploymentSchema.index({ serviceId: 1, environment: 1, createdAt: -1 });

module.exports = mongoose.model("Deployment", deploymentSchema);
