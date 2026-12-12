const Incident = require("../models/Incident");
const Service = require("../models/Service");
const User = require("../models/User");
const Deployment = require("../models/Deployment");
const IncidentEvent = require("../models/IncidentEvent");
const {
  withIncidentTransaction,
  recordIncidentEvents,
} = require("../services/incidentTimelineService");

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

const validateDeployments = async (req, serviceId, ids = [], session) => {
  for (const id of ids) {
    const deployment = await Deployment.findOne(
      deploymentFilter(req, id, serviceId)
    ).session(session);

    if (!deployment) return false;
  }
  return true;
};

const createIncident = async (req, res, next) => {
  const {
    serviceId,
    title,
    description,
    severity,
    relatedDeploymentIds = [],
  } = req.body;

  try {
    const result = await withIncidentTransaction(async (session) => {
      const service = await Service.findOne(
        serviceScope(req, serviceId)
      ).session(session);

      if (!service) {
        return {
          error: true,
          status: 404,
          message: "Service not found or inaccessible",
        };
      }

      const deploymentsValid = await validateDeployments(
        req,
        service._id,
        relatedDeploymentIds,
        session
      );

      if (!deploymentsValid) {
        return {
          error: true,
          status: 400,
          message: "One or more deployment references are invalid or inaccessible",
        };
      }

      const incident = new Incident({
        serviceId: service._id,
        ownerId: service.ownerId,
        reportedBy: req.user._id,
        title,
        description,
        severity,
        relatedDeploymentIds,
      });

      await incident.save({ session });

      const events = [
        {
          incidentId: incident._id,
          serviceId: incident.serviceId,
          ownerId: incident.ownerId,
          actorId: req.user._id,
          eventType: "incident_created",
          newValue: {
            severity: incident.severity,
            status: incident.status,
          },
        },
        ...relatedDeploymentIds.map((deploymentId) => ({
          incidentId: incident._id,
          serviceId: incident.serviceId,
          ownerId: incident.ownerId,
          actorId: req.user._id,
          eventType: "deployment_linked",
          deploymentId,
        })),
      ];

      await recordIncidentEvents(events, session);

      return { incident };
    });

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Incident created",
      data: {
        incident: serializeIncident(result.incident),
      },
    });
  } catch (error) {
    return next(error);
  }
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
  const updates = Object.fromEntries(
    allowed
      .filter((field) => Object.prototype.hasOwnProperty.call(req.body, field))
      .map((field) => [field, req.body[field]])
  );

  if (!Object.keys(updates).length) {
    return res.status(400).json({
      success: false,
      message: "At least one incident field is required",
    });
  }

  try {
    const result = await withIncidentTransaction(async (session) => {
      const current = await Incident.findOne(
        ownerScope(req, { _id: req.params.id })
      ).session(session);

      if (!current || current.status === "closed") {
        return { error: true, status: 404, message: "Incident not found" };
      }

      const previousSeverity = current.severity;
      const severityChanged =
        Object.prototype.hasOwnProperty.call(updates, "severity") &&
        updates.severity !== previousSeverity;

      const filter = ownerScope(req, {
        _id: req.params.id,
        status: { $ne: "closed" },
      });

      // Prevent a concurrent severity update from producing an
      // incorrect historical event.
      if (severityChanged) {
        filter.severity = previousSeverity;
      }

      const updated = await Incident.findOneAndUpdate(
        filter,
        { $set: updates },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updated) {
        return {
          error: true,
          status: 409,
          message: "Incident changed; retry the request",
        };
      }

      if (severityChanged) {
        await recordIncidentEvents(
          [{
            incidentId: updated._id,
            serviceId: updated.serviceId,
            ownerId: updated.ownerId,
            actorId: req.user._id,
            eventType: "severity_changed",
            previousValue: previousSeverity,
            newValue: updated.severity,
          }],
          session
        );
      }

      return { incident: updated };
    });

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Incident updated",
      data: { incident: serializeIncident(result.incident) },
    });
  } catch (error) {
    return next(error);
  }
};

const updateIncidentAssignment = async (req, res, next) => {
  try {
    const result = await withIncidentTransaction(async (session) => {
      const incident = await Incident.findOne(
        ownerScope(req, { _id: req.params.id })
      ).session(session);

      if (!incident) {
        return {
          error: true,
          status: 404,
          message: "Incident not found",
        };
      }

      const assignedTo = req.body.assignedTo;
      const previousAssignee = incident.assignedTo
        ? String(incident.assignedTo)
        : null;
      const newAssignee = assignedTo ? String(assignedTo) : null;

      if (req.user.role === "Engineer") {
        if (assignedTo && newAssignee !== String(req.user._id)) {
          return {
            error: true,
            status: 403,
            message: "Engineers may only assign incidents to themselves",
          };
        }

        if (
          incident.assignedTo &&
          previousAssignee !== String(req.user._id)
        ) {
          return {
            error: true,
            status: 403,
            message: "Engineers may only change their own assignment",
          };
        }
      }

      if (req.user.role === "Admin" && assignedTo) {
        const service = await Service.findOne({
          _id: incident.serviceId,
        }).session(session);

        const user = await User.findOne({
          _id: assignedTo,
          role: "Engineer",
          isActive: true,
        }).session(session);

        if (!service || !user || String(service.ownerId) !== String(user._id)) {
          return {
            error: true,
            status: 400,
            message: "Assigned user must be an active Engineer who owns the service",
          };
        }
      }

      // Avoid unnecessary writes and timeline events.
      if (previousAssignee === newAssignee) {
        return { incident };
      }

      const updated = await Incident.findOneAndUpdate(
        ownerScope(req, {
          _id: req.params.id,
          assignedTo: incident.assignedTo || null,
        }),
        { $set: { assignedTo } },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updated) {
        return {
          error: true,
          status: 409,
          message: "Incident assignment changed; retry the request",
        };
      }

      await recordIncidentEvents(
        [{
          incidentId: updated._id,
          serviceId: updated.serviceId,
          ownerId: updated.ownerId,
          actorId: req.user._id,
          eventType: "assignment_changed",
          previousValue: previousAssignee,
          newValue: newAssignee,
        }],
        session
      );

      return { incident: updated };
    });

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Incident assignment updated",
      data: { incident: serializeIncident(result.incident) },
    });
  } catch (error) {
    return next(error);
  }
};


const updateIncidentStatus = async (req, res, next) => {
  try {
    const result = await withIncidentTransaction(async (session) => {
      const current = await Incident.findOne(
        ownerScope(req, { _id: req.params.id })
      ).session(session);

      if (!current) {
        return {
          error: true,
          status: 404,
          message: "Incident not found",
        };
      }

      const nextStatus = req.body.status;
      const previousStatus = current.status;

      if (!transitions[previousStatus]?.has(nextStatus)) {
        return {
          error: true,
          status: 400,
          message: "Incident status transition is invalid",
        };
      }

      const set = { status: nextStatus };

      if (nextStatus === "acknowledged" && !current.acknowledgedAt) {
        set.acknowledgedAt = new Date();
      }

      if (nextStatus === "resolved" && !current.resolvedAt) {
        set.resolvedAt = new Date();
      }

      if (nextStatus === "closed" && !current.closedAt) {
        set.closedAt = new Date();
      }

      const updated = await Incident.findOneAndUpdate(
        ownerScope(req, {
          _id: req.params.id,
          status: previousStatus,
        }),
        { $set: set },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updated) {
        return {
          error: true,
          status: 409,
          message: "Incident status changed; retry the request",
        };
      }

      await recordIncidentEvents(
        [
          {
            incidentId: updated._id,
            serviceId: updated.serviceId,
            ownerId: updated.ownerId,
            actorId: req.user._id,
            eventType: "status_changed",
            previousValue: previousStatus,
            newValue: nextStatus,
          },
        ],
        session
      );

      return { incident: updated };
    });

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Incident status updated",
      data: {
        incident: serializeIncident(result.incident),
      },
    });
  } catch (error) {
    return next(error);
  }
};


const linkIncidentDeployment = async (req, res, next) => {
  try {
    const result = await withIncidentTransaction(async (session) => {
      const incident = await Incident.findOne(
        ownerScope(req, { _id: req.params.id })
      ).session(session);

      if (!incident) {
        return {
          error: true,
          status: 404,
          message: "Incident not found",
        };
      }

      const deployment = await Deployment.findOne(
        deploymentFilter(req, req.body.deploymentId, incident.serviceId)
      ).session(session);

      if (!deployment) {
        return {
          error: true,
          status: 404,
          message: "Deployment not found or inaccessible",
        };
      }

      const updated = await Incident.findOneAndUpdate(
        ownerScope(req, {
          _id: incident._id,
          relatedDeploymentIds: { $ne: deployment._id },
        }),
        { $addToSet: { relatedDeploymentIds: deployment._id } },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updated) {
        return {
          error: true,
          status: 409,
          message: "Deployment is already linked to this incident",
        };
      }

      await recordIncidentEvents(
        [
          {
            incidentId: updated._id,
            serviceId: updated.serviceId,
            ownerId: updated.ownerId,
            actorId: req.user._id,
            eventType: "deployment_linked",
            deploymentId: deployment._id,
          },
        ],
        session
      );

      return { incident: updated };
    });

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deployment linked to incident",
      data: { incident: serializeIncident(result.incident) },
    });
  } catch (error) {
    return next(error);
  }
};

const unlinkIncidentDeployment = async (req, res, next) => {
  try {
    const result = await withIncidentTransaction(async (session) => {
      const incident = await Incident.findOne(
        ownerScope(req, { _id: req.params.id })
      ).session(session);

      if (!incident) {
        return {
          error: true,
          status: 404,
          message: "Incident not found",
        };
      }

      const deployment = await Deployment.findOne(
        deploymentFilter(req, req.params.deploymentId, incident.serviceId)
      ).session(session);

      if (!deployment) {
        return {
          error: true,
          status: 404,
          message: "Deployment not found or inaccessible",
        };
      }

      const updated = await Incident.findOneAndUpdate(
        ownerScope(req, {
          _id: incident._id,
          relatedDeploymentIds: deployment._id,
        }),
        { $pull: { relatedDeploymentIds: deployment._id } },
        {
          new: true,
          session,
        }
      );

      if (!updated) {
        return {
          error: true,
          status: 404,
          message: "Deployment is not linked to this incident",
        };
      }

      await recordIncidentEvents(
        [
          {
            incidentId: updated._id,
            serviceId: updated.serviceId,
            ownerId: updated.ownerId,
            actorId: req.user._id,
            eventType: "deployment_unlinked",
            deploymentId: deployment._id,
          },
        ],
        session
      );

      return { incident: updated };
    });

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deployment unlinked from incident",
      data: { incident: serializeIncident(result.incident) },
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

const serializeIncidentEvent = (event) => {
  const source = event.toObject ? event.toObject() : event;

  const fields = [
    "incidentId",
    "serviceId",
    "ownerId",
    "actorId",
    "eventType",
    "previousValue",
    "newValue",
    "deploymentId",
    "createdAt",
  ];

  const result = {
    id: String(source.id || source._id),
  };

  for (const field of fields) {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }

  for (const field of [
    "incidentId",
    "serviceId",
    "ownerId",
    "actorId",
    "deploymentId",
  ]) {
    if (result[field]) {
      result[field] = String(result[field]);
    }
  }

  return result;
};

const listIncidentTimeline = async (req, res, next) => {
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
      incidentId: incident._id,
    };

    if (req.user.role !== "Admin") {
      filter.ownerId = req.user._id;
    }

    const events = await IncidentEvent.find(filter).sort({
      createdAt: -1,
      _id: -1,
    });

    return res.status(200).json({
      success: true,
      message: "Incident timeline retrieved",
      data: {
        events: events.map(serializeIncidentEvent),
      },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createIncident, listIncidents, getIncident, listServiceIncidents,
  updateIncident, updateIncidentAssignment, updateIncidentStatus, serializeIncident,
  linkIncidentDeployment, unlinkIncidentDeployment, listIncidentDeployments, serializeIncidentEvent, listIncidentTimeline,
};
