const { body, validationResult } = require("express-validator");

const registrationValidators = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Name is required")
    .bail()
    .isLength({ max: 100 })
    .withMessage("Name must be 100 characters or fewer"),
  body("email")
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("A valid email is required"),
  body("password")
    .isString()
    .withMessage("Password is required")
    .bail()
    .isLength({ min: 8, max: 128 })
    .withMessage("Password must be between 8 and 128 characters"),
];

const loginValidators = [
  body("email")
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("A valid email is required"),
  body("password")
    .isString()
    .withMessage("Password is required"),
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
  registrationValidators,
  loginValidators,
  handleValidationErrors,
};
