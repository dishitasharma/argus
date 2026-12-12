
const { body, param, query } = require("express-validator");

const postmortemStatuses = ["draft", "in_review", "published"];

const incidentIdValidator = [
  param("incidentId")
    .isMongoId()
    .withMessage("Incident ID is invalid"),
];

const postmortemIdValidator = [
  param("id")
    .isMongoId()
    .withMessage("Postmortem ID is invalid"),
];

const createPostmortemValidators = [
  body("incidentId")
    .isMongoId()
    .withMessage("Incident ID is invalid"),

  body("title")
    .trim()
    .notEmpty()
    .withMessage("Title is required")
    .bail()
    .isLength({ min: 3, max: 200 })
    .withMessage("Title must be between 3 and 200 characters"),

  body("summary")
    .trim()
    .notEmpty()
    .withMessage("Summary is required")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Summary must be 3000 characters or fewer"),

  body("impact")
    .trim()
    .notEmpty()
    .withMessage("Impact is required")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Impact must be 3000 characters or fewer"),

  body("rootCause")
    .trim()
    .notEmpty()
    .withMessage("Root cause is required")
    .bail()
    .isLength({ max: 5000 })
    .withMessage("Root cause must be 5000 characters or fewer"),

  body("contributingFactors")
    .optional()
    .isString()
    .withMessage("Contributing factors must be text")
    .bail()
    .trim()
    .isLength({ max: 3000 })
    .withMessage("Contributing factors must be 3000 characters or fewer"),

  body("resolution")
    .trim()
    .notEmpty()
    .withMessage("Resolution is required")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Resolution must be 3000 characters or fewer"),

  body("lessonsLearned")
    .optional()
    .isString()
    .withMessage("Lessons learned must be text")
    .bail()
    .trim()
    .isLength({ max: 3000 })
    .withMessage("Lessons learned must be 3000 characters or fewer"),
];

const updatePostmortemValidators = [
  body("title")
    .optional()
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage("Title must be between 3 and 200 characters"),

  body("summary")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Summary cannot be empty")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Summary must be 3000 characters or fewer"),

  body("impact")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Impact cannot be empty")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Impact must be 3000 characters or fewer"),

  body("rootCause")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Root cause cannot be empty")
    .bail()
    .isLength({ max: 5000 })
    .withMessage("Root cause must be 5000 characters or fewer"),

  body("contributingFactors")
    .optional()
    .isString()
    .withMessage("Contributing factors must be text")
    .bail()
    .trim()
    .isLength({ max: 3000 })
    .withMessage("Contributing factors must be 3000 characters or fewer"),

  body("resolution")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("Resolution cannot be empty")
    .bail()
    .isLength({ max: 3000 })
    .withMessage("Resolution must be 3000 characters or fewer"),

  body("lessonsLearned")
    .optional()
    .isString()
    .withMessage("Lessons learned must be text")
    .bail()
    .trim()
    .isLength({ max: 3000 })
    .withMessage("Lessons learned must be 3000 characters or fewer"),
];

const postmortemStatusValidators = [
  body("status")
    .isIn(postmortemStatuses)
    .withMessage("Postmortem status is invalid"),
];

const listPostmortemValidators = [
  query("incidentId")
    .optional()
    .isMongoId()
    .withMessage("Incident ID is invalid"),

  query("serviceId")
    .optional()
    .isMongoId()
    .withMessage("Service ID is invalid"),

  query("status")
    .optional()
    .isIn(postmortemStatuses)
    .withMessage("Postmortem status is invalid"),
];

module.exports = {
  incidentIdValidator,
  postmortemIdValidator,
  createPostmortemValidators,
  updatePostmortemValidators,
  postmortemStatusValidators,
  listPostmortemValidators,
};
