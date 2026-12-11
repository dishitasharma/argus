const express = require("express");
const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorize");
const {
  createDeployment,
  listDeployments,
  getDeployment,
  updateDeploymentStatus,
  listDeploymentIncidents,
} = require("../controllers/deploymentController");
const {
  createDeploymentValidators,
  deploymentIdValidator,
  statusValidators,
  handleValidationErrors,
} = require("../validators/deploymentValidators");

const router = express.Router();
const canManage = authorizeRoles("Admin", "Engineer");

router.get("/", authenticate, listDeployments);
router.post(
  "/",
  authenticate,
  canManage,
  createDeploymentValidators,
  handleValidationErrors,
  createDeployment
);
router.patch(
  "/:id/status",
  authenticate,
  canManage,
  deploymentIdValidator,
  statusValidators,
  handleValidationErrors,
  updateDeploymentStatus
);
router.get(
  "/:id/incidents",
  authenticate,
  deploymentIdValidator,
  handleValidationErrors,
  listDeploymentIncidents
);
router.get(
  "/:id",
  authenticate,
  deploymentIdValidator,
  handleValidationErrors,
  getDeployment
);

module.exports = router;
