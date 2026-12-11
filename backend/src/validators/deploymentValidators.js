const { body, param, validationResult } = require("express-validator");

const environments = ["development", "staging", "production"];
const transitionStatuses = ["in_progress", "succeeded", "failed", "cancelled"];
const versionPattern = /^[A-Za-z0-9][A-Za-z0-9._+/-]{0,199}$/;
const commitShaPattern = /^[a-fA-F0-9]{7,64}$/;

const deploymentIdValidator = [
  param("id").isMongoId().withMessage("Deployment ID is invalid"),
];

const serviceIdValidator = [
  param("serviceId").isMongoId().withMessage("Service ID is invalid"),
];

const createDeploymentValidators = [
  body("serviceId").isMongoId().withMessage("Service ID is invalid"),
  body("version")
    .trim()
    .notEmpty()
    .withMessage("Version is required")
    .bail()
    .matches(versionPattern)
    .withMessage("Version is invalid"),
  body("environment")
    .isIn(environments)
    .withMessage("Environment is invalid"),
  body("releaseNotes")
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 2000 })
    .withMessage("Release notes must be 2000 characters or fewer"),
  body("commitSha")
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .matches(commitShaPattern)
    .withMessage("Commit SHA must be a hexadecimal identifier between 7 and 64 characters"),
];

const statusValidators = [
  body("status")
    .isIn(transitionStatuses)
    .withMessage("Deployment status is invalid"),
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
  createDeploymentValidators,
  deploymentIdValidator,
  serviceIdValidator,
  statusValidators,
  handleValidationErrors,
};
