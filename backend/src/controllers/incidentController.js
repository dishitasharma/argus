const Incident = require("../models/Incident");
const Service = require("../models/Service");
const User = require("../models/User");
const Deployment = require("../models/Deployment");

const transitions = {
  open: new Set(["acknowledged", "investigating"]),
  acknowledged: new Set(["investigating", "resolved"]),
  investigating: new Set(["monitoring", "resolved"]),
  monitoring: new Set(["resolved", "investigating"]),
  resolved: new Set(["closed"]),
  closed: new Set(),
};

const incidentFields = [
  "id", "serviceId", "ownerId", "reportedBy", "assignedTo", "title", "description", "severity", "status",
  "relatedDeploymentIds", "acknowledgedAt", "resolvedAt", "closedAt", "createdAt", "updatedAt",
];

const serializeIncident = (incident) => {
  const source = incident.toObject ? incident.toObject() : incident;
  const result = {};
  for (const field of incidentFields) {
    if (field === "id") result.id = String(source.id || source._id);
    else if (source[field] !== undefined) result[field] = source[field];
  }
  for (const field of ["serviceId", "ownerId", "reportedBy", "assignedTo"]) {
    if (result[field]) result[field] = String(result[field]);
  }
  if (Array.isArray(result.relatedDeploymentIds)) {
    result.relatedDeploymentIds = result.relatedDeploymentIds.map(String);
  }
  return result;
};

const ownerScope = (req, filter = {}) => (
  req.user.role === "Admin" ? filter : { ...filter, ownerId: req.user._id }
);

const serviceScope = (req, serviceId, includeArchived = false) => {
  const filter = { _id: serviceId };
  if (!includeArchived) filter.status = { $ne: "archived" };
  if (req.user.role !== "Admin") filter.ownerId = req.user._id;
  return filter;
};

const deploymentFilter = (req, deploymentId, serviceId) => {
  const filter = { _id: deploymentId, serviceId };
  if (req.user.role !== "Admin") filter.ownerId = req.user._id;
  return filter;
};

const validateDeployments = async (req, serviceId, ids = []) => {
  const deployments = await Promise.all(ids.map((id) => Deployment.findOne(deploymentFilter(req, id, serviceId))));
  return deployments.every(Boolean);
};

const createIncident = async (req, res, next) => {
  const { serviceId, title, description, severity, relatedDeploymentIds = [] } = req.body;
  try {
    const service = await Service.findOne(serviceScope(req, serviceId));
    if (!service) return res.status(404).json({ success: false, message: "Service not found or inaccessible" });
    if (!(await validateDeployments(req, service._id, relatedDeploymentIds))) {
      return res.status(400).json({ success: false, message: "One or more deployment references are invalid or inaccessible" });
    }
    const incident = await Incident.create({
      serviceId: service._id,
      ownerId: service.ownerId,
      reportedBy: req.user._id,
      title,
      description,
      severity,
      relatedDeploymentIds,
    });
    return res.status(201).json({ success: true, message: "Incident created", data: { incident: serializeIncident(incident) } });
  } catch (error) { return next(error); }
};

const listIncidents = async (req, res, next) => {
  try {
    const filter = {};
    for (const field of ["serviceId", "severity", "status", "assignedTo"]) {
      if (req.query[field] !== undefined) filter[field] = req.query[field];
    }
    const incidents = await Incident.find(ownerScope(req, filter)).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, message: "Incidents retrieved", data: { incidents: incidents.map(serializeIncident) } });
  } catch (error) { return next(error); }
};

const getIncident = async (req, res, next) => {
  try {
    const incident = await Incident.findOne(ownerScope(req, { _id: req.params.id }));
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    return res.status(200).json({ success: true, message: "Incident retrieved", data: { incident: serializeIncident(incident) } });
  } catch (error) { return next(error); }
};

const listServiceIncidents = async (req, res, next) => {
  try {
    const service = await Service.findOne(serviceScope(req, req.params.serviceId, true));
    if (!service) return res.status(404).json({ success: false, message: "Service not found or inaccessible" });
    const incidents = await Incident.find(ownerScope(req, { serviceId: service._id })).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, message: "Service incidents retrieved", data: { incidents: incidents.map(serializeIncident) } });
  } catch (error) { return next(error); }
};

const updateIncident = async (req, res, next) => {
  const allowed = ["title", "description", "severity"];
  const updates = Object.fromEntries(allowed.filter((field) => Object.prototype.hasOwnProperty.call(req.body, field)).map((field) => [field, req.body[field]]));
  if (!Object.keys(updates).length) return res.status(400).json({ success: false, message: "At least one incident field is required" });
  try {
    const incident = await Incident.findOneAndUpdate(ownerScope(req, { _id: req.params.id, status: { $ne: "closed" } }), { $set: updates }, { new: true, runValidators: true });
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    return res.status(200).json({ success: true, message: "Incident updated", data: { incident: serializeIncident(incident) } });
  } catch (error) { return next(error); }
};

const updateIncidentAssignment = async (req, res, next) => {
  try {
    const incident = await Incident.findOne(ownerScope(req, { _id: req.params.id }));
    if (!incident) return res.status(404).json({ success: false, message: "Incident not found" });
    const assignedTo = req.body.assignedTo === null ? null : req.body.assignedTo;
    if (req.user.role === "Engineer") {
      if (assignedTo && String(assignedTo) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: "Engineers may only assign incidents to themselves" });
      }
      if (incident.assignedTo && String(incident.assignedTo) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: "Engineers may only change their own assignment" });
      }
    }
    if (req.user.role === "Admin" && assignedTo) {
      const service = await Service.findOne({ _id: incident.serviceId });
      const user = await User.findOne({ _id: assignedTo, role: "Engineer", isActive: true });
      if (!service || !user || String(service.ownerId) !== String(user._id)) {
        return res.status(400).json({ success: false, message: "Assigned user must be an active Engineer who owns the service" });
      }
    }
    const updated = await Incident.findOneAndUpdate(ownerScope(req, { _id: req.params.id }), { $set: { assignedTo } }, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ success: false, message: "Incident not found" });
    return res.status(200).json({ success: true, message: "Incident assignment updated", data: { incident: serializeIncident(updated) } });
  } catch (error) { return next(error); }
};

const updateIncidentStatus = async (req, res, next) => {
  try {
    const current = await Incident.findOne(ownerScope(req, { _id: req.params.id }));
    if (!current) return res.status(404).json({ success: false, message: "Incident not found" });
    if (!transitions[current.status]?.has(req.body.status)) {
      return res.status(400).json({ success: false, message: "Incident status transition is invalid" });
    }
    const set = { status: req.body.status };
    if (req.body.status === "acknowledged" && !current.acknowledgedAt) set.acknowledgedAt = new Date();
    if (req.body.status === "resolved" && !current.resolvedAt) set.resolvedAt = new Date();
    if (req.body.status === "closed" && !current.closedAt) set.closedAt = new Date();
    const updated = await Incident.findOneAndUpdate(ownerScope(req, { _id: req.params.id, status: current.status }), { $set: set }, { new: true, runValidators: true });
    if (!updated) return res.status(409).json({ success: false, message: "Incident status changed; retry the request" });
    return res.status(200).json({ success: true, message: "Incident status updated", data: { incident: serializeIncident(updated) } });
  } catch (error) { return next(error); }
};


const linkIncidentDeployment = async (req, res, next) => {
  try {
    const incident = await Incident.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident not found",
      });
    }

    const deployment = await Deployment.findOne(
      deploymentFilter(req, req.body.deploymentId, incident.serviceId)
    );

    if (!deployment) {
      return res.status(404).json({
        success: false,
        message: "Deployment not found or inaccessible",
      });
    }

    const updated = await Incident.findOneAndUpdate(
      ownerScope(req, {
        _id: incident._id,
        relatedDeploymentIds: { $ne: deployment._id },
      }),
      { $addToSet: { relatedDeploymentIds: deployment._id } },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Deployment is already linked to this incident",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deployment linked to incident",
      data: { incident: serializeIncident(updated) },
    });
  } catch (error) {
    return next(error);
  }
};

const unlinkIncidentDeployment = async (req, res, next) => {
  try {
    const incident = await Incident.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident not found",
      });
    }

    const deployment = await Deployment.findOne(
      deploymentFilter(req, req.params.deploymentId, incident.serviceId)
    );

    if (!deployment) {
      return res.status(404).json({
        success: false,
        message: "Deployment not found or inaccessible",
      });
    }

    const updated = await Incident.findOneAndUpdate(
      ownerScope(req, {
        _id: incident._id,
        relatedDeploymentIds: deployment._id,
      }),
      { $pull: { relatedDeploymentIds: deployment._id } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Deployment is not linked to this incident",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deployment unlinked from incident",
      data: { incident: serializeIncident(updated) },
    });
  } catch (error) {
    return next(error);
  }
};

const listIncidentDeployments = async (req, res, next) => {
  try {
    const incident = await Incident.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident not found",
      });
    }

    const filter = {
      _id: { $in: incident.relatedDeploymentIds },
      serviceId: incident.serviceId,
    };

    if (req.user.role !== "Admin") {
      filter.ownerId = req.user._id;
    }

    const deployments = await Deployment.find(filter).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Incident deployments retrieved",
      data: {
        deployments: deployments.map((deployment) => {
          const source = deployment.toObject ? deployment.toObject() : deployment;
          const fields = [
            "serviceId", "ownerId", "initiatedBy", "version",
            "environment", "status", "releaseNotes", "commitSha",
            "startedAt", "finishedAt", "createdAt", "updatedAt",
          ];

          const result = {};
          result.id = String(source.id || source._id);

          for (const field of fields) {
            if (source[field] !== undefined) {
              result[field] = source[field];
            }
          }

          for (const field of ["serviceId", "ownerId", "initiatedBy"]) {
            if (result[field]) result[field] = String(result[field]);
          }

          return result;
        }),
      },
    });
  } catch (error) {
    return next(error);
  }
};


module.exports = {
  createIncident, listIncidents, getIncident, listServiceIncidents,
  updateIncident, updateIncidentAssignment, updateIncidentStatus, serializeIncident,
  linkIncidentDeployment,
  unlinkIncidentDeployment,
  listIncidentDeployments,
};
