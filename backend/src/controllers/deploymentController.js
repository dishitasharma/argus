const Deployment = require("../models/Deployment");
const Service = require("../models/Service");
const Incident = require("../models/Incident");
const { serializeIncident } = require("./incidentController");

const terminalStatuses = new Set(["succeeded", "failed", "cancelled"]);
const allowedTransitions = {
  planned: new Set(["in_progress", "cancelled"]),
  in_progress: new Set(["succeeded", "failed", "cancelled"]),
  succeeded: new Set(),
  failed: new Set(),
  cancelled: new Set(),
};

const deploymentFields = [
  "id",
  "serviceId",
  "ownerId",
  "initiatedBy",
  "version",
  "environment",
  "status",
  "releaseNotes",
  "commitSha",
  "startedAt",
  "finishedAt",
  "createdAt",
  "updatedAt",
];

const serializeDeployment = (deployment) => {
  const source = deployment.toObject ? deployment.toObject() : deployment;
  const serialized = {};

  for (const field of deploymentFields) {
    if (field === "id") {
      serialized.id = String(source.id || source._id);
    } else if (source[field] !== undefined) {
      serialized[field] = source[field];
    }
  }

  for (const field of ["serviceId", "ownerId", "initiatedBy"]) {
    if (serialized[field]) {
      serialized[field] = String(serialized[field]);
    }
  }

  return serialized;
};

const deploymentScope = (req, filter = {}) => {
  if (req.user.role === "Admin") {
    return filter;
  }

  return { ...filter, ownerId: req.user._id };
};

const serviceScope = (req, serviceId) => {
  const filter = { _id: serviceId, status: { $ne: "archived" } };

  if (req.user.role !== "Admin") {
    filter.ownerId = req.user._id;
  }

  return filter;
};

const createDeployment = async (req, res, next) => {
  const { serviceId, version, environment, releaseNotes, commitSha } = req.body;

  try {
    const service = await Service.findOne(serviceScope(req, serviceId));

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service not found or inaccessible",
      });
    }

    const deployment = await Deployment.create({
      serviceId: service._id,
      ownerId: service.ownerId,
      initiatedBy: req.user._id,
      version,
      environment,
      releaseNotes,
      commitSha,
    });

    return res.status(201).json({
      success: true,
      message: "Deployment created",
      data: { deployment: serializeDeployment(deployment) },
    });
  } catch (error) {
    return next(error);
  }
};

const listDeployments = async (req, res, next) => {
  try {
    const deployments = await Deployment.find(deploymentScope(req)).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Deployments retrieved",
      data: { deployments: deployments.map(serializeDeployment) },
    });
  } catch (error) {
    return next(error);
  }
};

const getDeployment = async (req, res, next) => {
  try {
    const deployment = await Deployment.findOne(deploymentScope(req, { _id: req.params.id }));

    if (!deployment) {
      return res.status(404).json({ success: false, message: "Deployment not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Deployment retrieved",
      data: { deployment: serializeDeployment(deployment) },
    });
  } catch (error) {
    return next(error);
  }
};

const listServiceDeployments = async (req, res, next) => {
  try {
    const service = await Service.findOne(serviceScope(req, req.params.serviceId));

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service not found or inaccessible",
      });
    }

    const deployments = await Deployment.find(
      deploymentScope(req, { serviceId: service._id })
    ).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Service deployments retrieved",
      data: { deployments: deployments.map(serializeDeployment) },
    });
  } catch (error) {
    return next(error);
  }
};

const updateDeploymentStatus = async (req, res, next) => {
  const { status } = req.body;

  try {
    const currentDeployment = await Deployment.findOne(
      deploymentScope(req, { _id: req.params.id })
    );

    if (!currentDeployment) {
      return res.status(404).json({ success: false, message: "Deployment not found" });
    }

    if (!allowedTransitions[currentDeployment.status]?.has(status)) {
      return res.status(400).json({
        success: false,
        message: "Deployment status transition is invalid",
      });
    }

    const now = new Date();
    const update = { $set: { status } };

    if (status === "in_progress") {
      update.$set.startedAt = now;
    }

    if (terminalStatuses.has(status)) {
      update.$set.finishedAt = now;
    }

    const updatedDeployment = await Deployment.findOneAndUpdate(
      deploymentScope(req, { _id: req.params.id, status: currentDeployment.status }),
      update,
      { new: true, runValidators: true }
    );

    if (!updatedDeployment) {
      return res.status(409).json({
        success: false,
        message: "Deployment status changed; retry the request",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deployment status updated",
      data: { deployment: serializeDeployment(updatedDeployment) },
    });
  } catch (error) {
    return next(error);
  }
};


const listDeploymentIncidents = async (req, res, next) => {
  try {
    const deployment = await Deployment.findOne(
      deploymentScope(req, { _id: req.params.id })
    );

    if (!deployment) {
      return res.status(404).json({
        success: false,
        message: "Deployment not found",
      });
    }

    const incidents = await Incident.find(
      deploymentScope(req, {
        serviceId: deployment.serviceId,
        relatedDeploymentIds: deployment._id,
      })
    ).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Deployment incidents retrieved",
      data: { incidents: incidents.map(serializeIncident) },
    });
  } catch (error) {
    return next(error);
  }
};


module.exports = {
  createDeployment,
  listDeployments,
  getDeployment,
  listServiceDeployments,
  updateDeploymentStatus,
  listDeploymentIncidents
};
