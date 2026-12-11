const mongoose = require("mongoose");

const incidentSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    severity: { type: String, enum: ["SEV-1", "SEV-2", "SEV-3", "SEV-4"], required: true },
    status: { type: String, enum: ["open", "acknowledged", "investigating", "monitoring", "resolved", "closed"], default: "open", required: true },
    relatedDeploymentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Deployment" }],
    acknowledgedAt: Date,
    resolvedAt: Date,
    closedAt: Date,
  },
  { timestamps: true }
);

incidentSchema.index({ ownerId: 1, createdAt: -1 });
incidentSchema.index({ serviceId: 1, status: 1, createdAt: -1 });
incidentSchema.index({ ownerId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("Incident", incidentSchema);
