
const { body, param, query } = require("express-validator");

const priorities = ["low", "medium", "high", "critical"];
const statuses = ["open", "in_progress", "completed", "cancelled"];

const postmortemIdValidator = [
  param("postmortemId")
    .isMongoId()
    .withMessage("Postmortem ID is invalid"),
];

const actionIdValidator = [
  param("id")
    .isMongoId()
    .withMessage("Corrective action ID is invalid"),
];

const createActionValidators = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Title is required")
    .bail()
    .isLength({ min: 3, max: 200 })
    .withMessage("Title must be between 3 and 200 characters"),

  body("description")
    .trim()
    .notEmpty()
    .withMessage("Description is required")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Description must be 3000 characters or fewer"),

  body("assignedTo")
    .optional({ nullable: true })
    .isMongoId()
    .withMessage("Assigned user ID is invalid"),

  body("priority")
    .optional()
    .isIn(priorities)
    .withMessage("Priority is invalid"),

  body("dueDate")
    .optional({ nullable: true })
    .isISO8601()
    .withMessage("Due date must be a valid ISO 8601 date")
    .toDate(),
];

const updateActionValidators = [
  body("title")
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage("Title must be between 3 and 200 characters"),

  body("description")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Description cannot be empty")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Description must be 3000 characters or fewer"),

  body("assignedTo")
    .optional({ nullable: true })
    .isMongoId()
    .withMessage("Assigned user ID is invalid"),

  body("priority")
    .optional()
    .isIn(priorities)
    .withMessage("Priority is invalid"),

  body("dueDate")
    .optional({ nullable: true })
    .isISO8601()
    .withMessage("Due date must be a valid ISO 8601 date")
    .toDate(),
];

const actionStatusValidators = [
  body("status")
    .isIn(statuses)
    .withMessage("Corrective action status is invalid"),
];

const listActionValidators = [
  query("status")
    .optional()
    .isIn(statuses)
    .withMessage("Corrective action status is invalid"),

  query("priority")
    .optional()
    .isIn(priorities)
    .withMessage("Priority is invalid"),

  query("assignedTo")
    .optional()
    .isMongoId()
    .withMessage("Assigned user ID is invalid"),
];

const assignmentValidators = [
  body("assignedTo")
    .exists()
    .withMessage("Assigned user ID or null is required")
    .bail()
    .custom((value) =>
      value === null ||
      (typeof value === "string" && /^[a-f\d]{24}$/i.test(value))
    )
    .withMessage("Assigned user ID must be a valid MongoDB ID or null"),
];

module.exports = {
  postmortemIdValidator,
  actionIdValidator,
  createActionValidators,
  updateActionValidators,
  actionStatusValidators,
  listActionValidators,
  assignmentValidators
};
