
const Postmortem = require("../models/Postmortem");
const Incident = require("../models/Incident");

const postmortemFields = [
  "id",
  "incidentId",
  "serviceId",
  "ownerId",
  "createdBy",
  "title",
  "summary",
  "impact",
  "rootCause",
  "contributingFactors",
  "resolution",
  "lessonsLearned",
  "status",
  "publishedAt",
  "createdAt",
  "updatedAt",
];

const serializePostmortem = (postmortem) => {
  const source = postmortem.toObject
    ? postmortem.toObject()
    : postmortem;

  const result = {};

  for (const field of postmortemFields) {
    if (field === "id") {
      result.id = String(source.id || source._id);
    } else if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }

  for (const field of [
    "incidentId",
    "serviceId",
    "ownerId",
    "createdBy",
  ]) {
    if (result[field]) {
      result[field] = String(result[field]);
    }
  }

  return result;
};

const ownerScope = (req, filter = {}) => (
  req.user.role === "Admin"
    ? filter
    : { ...filter, ownerId: req.user._id }
);

const handleDuplicatePostmortem = (error, res, next) => {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A postmortem already exists for this incident",
    });
  }

  return next(error);
};

const createPostmortem = async (req, res, next) => {
  const {
    incidentId,
    title,
    summary,
    impact,
    rootCause,
    contributingFactors,
    resolution,
    lessonsLearned,
  } = req.body;

  try {
    const incident = await Incident.findOne(
      ownerScope(req, { _id: incidentId })
    );

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident not found",
      });
    }

    if (!["resolved", "closed"].includes(incident.status)) {
      return res.status(400).json({
        success: false,
        message: "A postmortem can only be created for a resolved or closed incident",
      });
    }

    const postmortem = await Postmortem.create({
      incidentId: incident._id,
      serviceId: incident.serviceId,
      ownerId: incident.ownerId,
      createdBy: req.user._id,
      title,
      summary,
      impact,
      rootCause,
      contributingFactors,
      resolution,
      lessonsLearned,
    });

    return res.status(201).json({
      success: true,
      message: "Postmortem created",
      data: {
        postmortem: serializePostmortem(postmortem),
      },
    });
  } catch (error) {
    return handleDuplicatePostmortem(error, res, next);
  }
};

const listPostmortems = async (req, res, next) => {
  try {
    const filter = {};

    for (const field of ["incidentId", "serviceId", "status"]) {
      if (req.query[field] !== undefined) {
        filter[field] = req.query[field];
      }
    }

    const postmortems = await Postmortem.find(
      ownerScope(req, filter)
    ).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Postmortems retrieved",
      data: {
        postmortems: postmortems.map(serializePostmortem),
      },
    });
  } catch (error) {
    return next(error);
  }
};


const getPostmortem = async (req, res, next) => {
  try {
    const postmortem = await Postmortem.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!postmortem) {
      return res.status(404).json({
        success: false,
        message: "Postmortem not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Postmortem retrieved",
      data: {
        postmortem: serializePostmortem(postmortem),
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getPostmortemByIncident = async (req, res, next) => {
  try {
    const postmortem = await Postmortem.findOne(
      ownerScope(req, { incidentId: req.params.incidentId })
    );

    if (!postmortem) {
      return res.status(404).json({
        success: false,
        message: "Postmortem not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Postmortem retrieved",
      data: {
        postmortem: serializePostmortem(postmortem),
      },
    });
  } catch (error) {
    return next(error);
  }
};

const updatePostmortem = async (req, res, next) => {
  const allowedFields = [
    "title",
    "summary",
    "impact",
    "rootCause",
    "contributingFactors",
    "resolution",
    "lessonsLearned",
  ];

  const updates = Object.fromEntries(
    allowedFields
      .filter((field) =>
        Object.prototype.hasOwnProperty.call(req.body, field)
      )
      .map((field) => [field, req.body[field]])
  );

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      success: false,
      message: "No valid fields provided for update",
    });
  }

  try {
    const updated = await Postmortem.findOneAndUpdate(
      ownerScope(req, {
        _id: req.params.id,
        status: { $in: ["draft", "in_review"] },
      }),
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updated) {
      const existing = await Postmortem.findOne(
        ownerScope(req, { _id: req.params.id })
      );

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Postmortem not found",
        });
      }

      return res.status(409).json({
        success: false,
        message: "Published postmortems cannot be edited",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Postmortem updated",
      data: {
        postmortem: serializePostmortem(updated),
      },
    });
  } catch (error) {
    return next(error);
  }
};

const updatePostmortemStatus = async (req, res, next) => {
  const { status } = req.body;

  try {
    const postmortem = await Postmortem.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!postmortem) {
      return res.status(404).json({
        success: false,
        message: "Postmortem not found",
      });
    }

    const allowedTransitions = {
      draft: ["in_review"],
      in_review: ["draft", "published"],
      published: [],
    };

    if (status === "published" && req.user.role !== "Admin") {
      return res.status(403).json({
        success: false,
        message: "Only Admins can publish postmortems",
      });
    }

    if (!allowedTransitions[postmortem.status]?.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition postmortem from ${postmortem.status} to ${status}`,
      });
    }

    const updates = { status };

    if (status === "published") {
      updates.publishedAt = new Date();
    }

    const updated = await Postmortem.findOneAndUpdate(
      ownerScope(req, {
        _id: postmortem._id,
        status: postmortem.status,
      }),
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Postmortem status changed concurrently. Please retry.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Postmortem status updated",
      data: {
        postmortem: serializePostmortem(updated),
      },
    });
  } catch (error) {
    return next(error);
  }
};


module.exports = {
  serializePostmortem,
  createPostmortem,
  listPostmortems,
  getPostmortem,
  getPostmortemByIncident,
  updatePostmortem,
  updatePostmortemStatus,
};