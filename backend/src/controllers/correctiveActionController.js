
const CorrectiveAction = require("../models/CorrectiveAction");
const Postmortem = require("../models/Postmortem");
const User = require("../models/User");

const actionFields = [
  "id",
  "postmortemId",
  "incidentId",
  "serviceId",
  "ownerId",
  "title",
  "description",
  "assignedTo",
  "priority",
  "status",
  "dueDate",
  "completedAt",
  "createdAt",
  "updatedAt",
];

const serializeAction = (action) => {
  const source = action.toObject ? action.toObject() : action;
  const result = {};

  for (const field of actionFields) {
    if (field === "id") {
      result.id = String(source.id || source._id);
    } else if (source[field] !== undefined) {
      result[field] = source[field];
    }
  }

  for (const field of [
    "postmortemId",
    "incidentId",
    "serviceId",
    "ownerId",
    "assignedTo",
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

const validateAssignee = async (assignedTo, ownerId) => {
  if (!assignedTo) {
    return true;
  }

  const user = await User.findOne({
    _id: assignedTo,
    role: "Engineer",
    isActive: true,
  });

  return Boolean(user && String(user._id) === String(ownerId));
};

const createCorrectiveAction = async (req, res, next) => {
  const {
    title,
    description,
    assignedTo,
    priority,
    dueDate,
  } = req.body;

  try {
    const postmortem = await Postmortem.findOne(
      ownerScope(req, { _id: req.params.postmortemId })
    );

    if (!postmortem) {
      return res.status(404).json({
        success: false,
        message: "Postmortem not found",
      });
    }

    if (assignedTo) {
      const validAssignee = await validateAssignee(
        assignedTo,
        postmortem.ownerId
      );

      if (!validAssignee) {
        return res.status(400).json({
          success: false,
          message: "Assignee must be an active Engineer who owns the linked service",
        });
      }
    }

    const action = await CorrectiveAction.create({
      postmortemId: postmortem._id,
      incidentId: postmortem.incidentId,
      serviceId: postmortem.serviceId,
      ownerId: postmortem.ownerId,
      title,
      description,
      assignedTo,
      priority,
      dueDate,
    });

    return res.status(201).json({
      success: true,
      message: "Corrective action created",
      data: {
        action: serializeAction(action),
      },
    });
  } catch (error) {
    return next(error);
  }
};

const listCorrectiveActions = async (req, res, next) => {
  try {
    const postmortem = await Postmortem.findOne(
      ownerScope(req, { _id: req.params.postmortemId })
    );

    if (!postmortem) {
      return res.status(404).json({
        success: false,
        message: "Postmortem not found",
      });
    }

    const actions = await CorrectiveAction.find(
      ownerScope(req, { postmortemId: postmortem._id })
    ).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Corrective actions retrieved",
      data: {
        actions: actions.map(serializeAction),
      },
    });
  } catch (error) {
    return next(error);
  }
};


const getCorrectiveAction = async (req, res, next) => {
  try {
    const action = await CorrectiveAction.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!action) {
      return res.status(404).json({
        success: false,
        message: "Corrective action not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Corrective action retrieved",
      data: { action: serializeAction(action) },
    });
  } catch (error) {
    return next(error);
  }
};

const updateCorrectiveAction = async (req, res, next) => {
  const allowedFields = ["title", "description", "priority", "dueDate"];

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
    const updated = await CorrectiveAction.findOneAndUpdate(
      ownerScope(req, {
        _id: req.params.id,
        status: { $in: ["open", "in_progress"] },
      }),
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!updated) {
      const existing = await CorrectiveAction.findOne(
        ownerScope(req, { _id: req.params.id })
      );

      if (!existing) {
        return res.status(404).json({
          success: false,
          message: "Corrective action not found",
        });
      }

      return res.status(409).json({
        success: false,
        message: "Completed or cancelled actions cannot be edited",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Corrective action updated",
      data: { action: serializeAction(updated) },
    });
  } catch (error) {
    return next(error);
  }
};

const updateCorrectiveActionAssignment = async (req, res, next) => {
  const { assignedTo } = req.body;

  try {
    const action = await CorrectiveAction.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!action) {
      return res.status(404).json({
        success: false,
        message: "Corrective action not found",
      });
    }

    if (["completed", "cancelled"].includes(action.status)) {
      return res.status(409).json({
        success: false,
        message: "Completed or cancelled actions cannot be reassigned",
      });
    }

    if (assignedTo) {
      const validAssignee = await validateAssignee(
        assignedTo,
        action.ownerId
      );

      if (!validAssignee) {
        return res.status(400).json({
          success: false,
          message: "Assignee must be an active Engineer who owns the linked service",
        });
      }
    }

    const previousAssignee = action.assignedTo
      ? String(action.assignedTo)
      : null;

    const newAssignee = assignedTo ? String(assignedTo) : null;

    if (previousAssignee === newAssignee) {
      return res.status(200).json({
        success: true,
        message: "Corrective action assignment unchanged",
        data: { action: serializeAction(action) },
      });
    }

    const updated = await CorrectiveAction.findOneAndUpdate(
      ownerScope(req, {
        _id: action._id,
        assignedTo: action.assignedTo || null,
        status: action.status,
      }),
      { $set: { assignedTo: assignedTo || null } },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Corrective action changed concurrently. Please retry.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Corrective action assignment updated",
      data: { action: serializeAction(updated) },
    });
  } catch (error) {
    return next(error);
  }
};

const updateCorrectiveActionStatus = async (req, res, next) => {
  const { status } = req.body;

  const allowedTransitions = {
    open: ["in_progress", "cancelled"],
    in_progress: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
  };

  try {
    const action = await CorrectiveAction.findOne(
      ownerScope(req, { _id: req.params.id })
    );

    if (!action) {
      return res.status(404).json({
        success: false,
        message: "Corrective action not found",
      });
    }

    if (!allowedTransitions[action.status]?.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition action from ${action.status} to ${status}`,
      });
    }

    const updates = { status };

    if (status === "completed") {
      updates.completedAt = new Date();
    }

    const updated = await CorrectiveAction.findOneAndUpdate(
      ownerScope(req, {
        _id: action._id,
        status: action.status,
      }),
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(409).json({
        success: false,
        message: "Corrective action status changed concurrently. Please retry.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Corrective action status updated",
      data: { action: serializeAction(updated) },
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  serializeAction,
  createCorrectiveAction,
  listCorrectiveActions,
  getCorrectiveAction,
  updateCorrectiveAction,
  updateCorrectiveActionAssignment,
  updateCorrectiveActionStatus,
};
