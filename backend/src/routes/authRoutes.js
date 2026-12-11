const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { register, login, getCurrentUser } = require("../controllers/authController");
const authenticate = require("../middleware/authenticate");
const {
  registrationValidators,
  loginValidators,
  handleValidationErrors,
} = require("../validators/authValidators");

const router = express.Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many authentication attempts. Please try again later.",
    });
  },
});

router.get("/me", authenticate, getCurrentUser);

router.post(
  "/register",
  authRateLimit,
  registrationValidators,
  handleValidationErrors,
  register
);
router.post(
  "/login",
  authRateLimit,
  loginValidators,
  handleValidationErrors,
  login
);

module.exports = router;
