const { body, param, validationResult } = require("express-validator");

const environments = ["development", "staging", "production"];
const criticalities = ["low", "medium", "high", "critical"];
const mutableStatuses = ["operational", "degraded", "maintenance"];

const optionalText = (field, maxLength) => body(field)
  .optional({ nullable: true })
  .trim()
  .isLength({ max: maxLength })
  .withMessage(`${field} must be ${maxLength} characters or fewer`);

const nameValidator = body("name")
  .trim()
  .notEmpty()
  .withMessage("Name is required")
  .bail()
  .isLength({ min: 2, max: 120 })
  .withMessage("Name must be between 2 and 120 characters");

const descriptionValidator = optionalText("description", 1000);
const environmentsValidator = body("environments")
  .optional()
  .isArray({ max: 3 })
  .withMessage("Environments must be an array of up to 3 values");
const environmentValuesValidator = body("environments.*")
  .optional()
  .isIn(environments)
  .withMessage("Environment is invalid");
const criticalityValidator = body("criticality")
  .optional()
  .isIn(criticalities)
  .withMessage("Criticality is invalid");
const repositoryUrlValidator = body("repositoryUrl")
  .optional({ nullable: true, checkFalsy: true })
  .isURL({ protocols: ["http", "https"], require_protocol: true })
  .withMessage("Repository URL must be a valid HTTP or HTTPS URL");

const createServiceValidators = [
  nameValidator,
  descriptionValidator,
  environmentsValidator,
  environmentValuesValidator,
  criticalityValidator,
  repositoryUrlValidator,
];

const updateServiceValidators = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage("Name must be between 2 and 120 characters"),
  descriptionValidator,
  environmentsValidator,
  environmentValuesValidator,
  criticalityValidator,
  repositoryUrlValidator,
];

const statusValidators = [
  body("status")
    .isIn(mutableStatuses)
    .withMessage("Status must be operational, degraded, or maintenance"),
];

const serviceIdValidator = [
  param("id").isMongoId().withMessage("Service ID is invalid"),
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
  createServiceValidators,
  updateServiceValidators,
  statusValidators,
  serviceIdValidator,
  handleValidationErrors,
};
