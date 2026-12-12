
const mongoose = require("mongoose");

const correctiveActionSchema = new mongoose.Schema(
  {
    postmortemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Postmortem",
      required: true,
      immutable: true,
    },
    incidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Incident",
      required: true,
      immutable: true,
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
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: "medium",
      required: true,
    },
    status: {
      type: String,
      enum: ["open", "in_progress", "completed", "cancelled"],
      default: "open",
      required: true,
    },
    dueDate: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

correctiveActionSchema.index({ postmortemId: 1, createdAt: -1 });
correctiveActionSchema.index({ ownerId: 1, status: 1, dueDate: 1 });
correctiveActionSchema.index({ assignedTo: 1, status: 1, dueDate: 1 });

module.exports = mongoose.model("CorrectiveAction", correctiveActionSchema);
