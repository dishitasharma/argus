const Service = require("../models/Service");

const serviceFields = [
  "id",
  "name",
  "description",
  "ownerId",
  "environments",
  "criticality",
  "status",
  "repositoryUrl",
  "createdAt",
  "updatedAt",
];

const serializeService = (service) => {
  const source = service.toObject ? service.toObject() : service;
  const serialized = {};

  for (const field of serviceFields) {
    if (field === "id") {
      serialized.id = String(source.id || source._id);
    } else if (source[field] !== undefined) {
      serialized[field] = source[field];
    }
  }

  if (serialized.ownerId) {
    serialized.ownerId = String(serialized.ownerId);
  }

  return serialized;
};

const scopeForUser = (req, filter = {}) => {
  if (req.user.role === "Admin") {
    return filter;
  }

  return { ...filter, ownerId: req.user._id };
};

const duplicateNameError = (error, res, next) => {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A service with this name already exists for this owner",
    });
  }

  return next(error);
};

const createService = async (req, res, next) => {
  const { name, description, environments, criticality, repositoryUrl } = req.body;

  try {
    const service = await Service.create({
      name,
      description,
      environments,
      criticality,
      repositoryUrl,
      ownerId: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Service created",
      data: { service: serializeService(service) },
    });
  } catch (error) {
    return duplicateNameError(error, res, next);
  }
};

const listServices = async (req, res, next) => {
  try {
    const services = await Service.find(scopeForUser(req, { status: { $ne: "archived" } }))
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Services retrieved",
      data: { services: services.map(serializeService) },
    });
  } catch (error) {
    return next(error);
  }
};

const getService = async (req, res, next) => {
  try {
    const service = await Service.findOne(scopeForUser(req, { _id: req.params.id }));

    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Service retrieved",
      data: { service: serializeService(service) },
    });
  } catch (error) {
    return next(error);
  }
};

const updateService = async (req, res, next) => {
  const allowedFields = ["name", "description", "environments", "criticality", "repositoryUrl"];
  const updates = Object.fromEntries(
    allowedFields
      .filter((field) => Object.prototype.hasOwnProperty.call(req.body, field))
      .map((field) => [field, req.body[field]])
  );

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      success: false,
      message: "At least one service field is required",
    });
  }

  try {
    const service = await Service.findOneAndUpdate(
      scopeForUser(req, { _id: req.params.id, status: { $ne: "archived" } }),
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Service updated",
      data: { service: serializeService(service) },
    });
  } catch (error) {
    return duplicateNameError(error, res, next);
  }
};

const updateServiceStatus = async (req, res, next) => {
  try {
    const service = await Service.findOneAndUpdate(
      scopeForUser(req, { _id: req.params.id, status: { $ne: "archived" } }),
      { $set: { status: req.body.status } },
      { new: true, runValidators: true }
    );

    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Service status updated",
      data: { service: serializeService(service) },
    });
  } catch (error) {
    return next(error);
  }
};

const archiveService = async (req, res, next) => {
  try {
    const service = await Service.findOneAndUpdate(
      scopeForUser(req, { _id: req.params.id, status: { $ne: "archived" } }),
      { $set: { status: "archived" } },
      { new: true, runValidators: true }
    );

    if (!service) {
      return res.status(404).json({ success: false, message: "Service not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Service archived",
      data: { service: serializeService(service) },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createService,
  listServices,
  getService,
  updateService,
  updateServiceStatus,
  archiveService,
};
