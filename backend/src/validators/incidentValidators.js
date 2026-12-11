const { body, param, query, validationResult } = require("express-validator");

const severities = ["SEV-1", "SEV-2", "SEV-3", "SEV-4"];
const statuses = ["open", "acknowledged", "investigating", "monitoring", "resolved", "closed"];

const optionalText = (field, maxLength) => body(field)
  .optional({ nullable: true })
  .trim()
  .isLength({ max: maxLength })
  .withMessage(`${field} must be ${maxLength} characters or fewer`);

const incidentIdValidator = [param("id").isMongoId().withMessage("Incident ID is invalid")];
const deploymentIdValidator = [
  param("deploymentId").isMongoId().withMessage("Deployment ID is invalid"),
];

const linkDeploymentValidators = [
  body("deploymentId").isMongoId().withMessage("Deployment ID is invalid"),
];
const serviceIdValidator = [param("serviceId").isMongoId().withMessage("Service ID is invalid")];

const relatedDeploymentIdsValidator = [
  body("relatedDeploymentIds")
    .optional()
    .isArray()
    .withMessage("Related deployment IDs must be an array")
    .bail()
    .custom((ids) => new Set(ids.map(String)).size === ids.length)
    .withMessage("Related deployment IDs must be unique"),
  body("relatedDeploymentIds.*")
    .optional()
    .isMongoId()
    .withMessage("Related deployment ID is invalid"),
];

const createIncidentValidators = [
  body("serviceId").isMongoId().withMessage("Service ID is invalid"),
  body("title").trim().notEmpty().withMessage("Title is required").bail()
    .isLength({ min: 3, max: 200 }).withMessage("Title must be between 3 and 200 characters"),
  body("description").trim().notEmpty().withMessage("Description is required").bail()
    .isLength({ max: 5000 }).withMessage("Description must be 5000 characters or fewer"),
  body("severity").isIn(severities).withMessage("Severity is invalid"),
  ...relatedDeploymentIdsValidator,
];

const updateIncidentValidators = [
  body("title").optional().trim().isLength({ min: 3, max: 200 }).withMessage("Title must be between 3 and 200 characters"),
  body("description").optional().trim().notEmpty().withMessage("Description is required").bail()
    .isLength({ max: 5000 }).withMessage("Description must be 5000 characters or fewer"),
  body("severity").optional().isIn(severities).withMessage("Severity is invalid"),
];

const listIncidentValidators = [
  query("serviceId").optional().isMongoId().withMessage("Service ID is invalid"),
  query("status").optional().isIn(statuses).withMessage("Status is invalid"),
  query("severity").optional().isIn(severities).withMessage("Severity is invalid"),
  query("assignedTo").optional().isMongoId().withMessage("Assigned user ID is invalid"),
];

const assignmentValidators = [
  body("assignedTo")
    .custom((value, { req }) => {
      if (!Object.prototype.hasOwnProperty.call(req.body, "assignedTo")) {
        throw new Error("Assigned user ID is required");
      }
      if (value === null) return true;
      return typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value);
    })
    .withMessage("Assigned user ID must be a valid MongoDB ID or null"),
];

const statusValidators = [
  body("status").isIn(statuses).withMessage("Incident status is invalid"),
];

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map(({ path, msg }) => ({ field: path, message: msg })),
    });
  }
  return next();
};

module.exports = {
  createIncidentValidators,
  updateIncidentValidators,
  listIncidentValidators,
  incidentIdValidator,
  serviceIdValidator,
  assignmentValidators,
  statusValidators,
  handleValidationErrors,
  deploymentIdValidator,
  linkDeploymentValidators,
};
