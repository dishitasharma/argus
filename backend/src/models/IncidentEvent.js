
const mongoose = require("mongoose");

const incidentEventSchema = new mongoose.Schema(
  {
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
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    eventType: {
      type: String,
      enum: [
        "incident_created",
        "status_changed",
        "assignment_changed",
        "severity_changed",
        "deployment_linked",
        "deployment_unlinked",
      ],
      required: true,
      immutable: true,
    },
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
      immutable: true,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
      immutable: true,
    },
    deploymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Deployment",
      immutable: true,
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
  }
);

incidentEventSchema.index({ incidentId: 1, createdAt: -1 });
incidentEventSchema.index({ ownerId: 1, createdAt: -1 });

module.exports = mongoose.model("IncidentEvent", incidentEventSchema);
