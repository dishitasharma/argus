const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    environments: {
      type: [String],
      enum: ["development", "staging", "production"],
      default: [],
    },
    criticality: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
    },
    status: {
      type: String,
      enum: ["operational", "degraded", "maintenance", "archived"],
      default: "operational",
    },
    repositoryUrl: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({ ownerId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model("Service", serviceSchema);
