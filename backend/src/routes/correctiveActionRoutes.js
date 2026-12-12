
const express = require("express");

const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorize");

const {
  updateCorrectiveAction,
  updateCorrectiveActionAssignment,
  updateCorrectiveActionStatus,
} = require("../controllers/correctiveActionController");

const {
  actionIdValidator,
  updateActionValidators,
  actionStatusValidators,
  assignmentValidators,
} = require("../validators/correctiveActionValidators");

const {
  handleValidationErrors,
} = require("../validators/incidentValidators");

const router = express.Router();

const canManage = authorizeRoles("Admin", "Engineer");

router.patch(
  "/:id",
  authenticate,
  canManage,
  actionIdValidator,
  updateActionValidators,
  handleValidationErrors,
  updateCorrectiveAction
);

router.patch(
  "/:id/assignment",
  authenticate,
  canManage,
  actionIdValidator,
  assignmentValidators,
  handleValidationErrors,
  updateCorrectiveActionAssignment
);

router.patch(
  "/:id/status",
  authenticate,
  canManage,
  actionIdValidator,
  actionStatusValidators,
  handleValidationErrors,
  updateCorrectiveActionStatus
);

module.exports = router;
