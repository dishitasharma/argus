const express = require("express");
const { param } = require("express-validator");
const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorize");
const {
  createService,
  listServices,
  getService,
  updateService,
  updateServiceStatus,
  archiveService,
} = require("../controllers/serviceController");
const { listServiceDeployments } = require("../controllers/deploymentController");
const { listServiceIncidents } = require("../controllers/incidentController");
const {
  createServiceValidators,
  updateServiceValidators,
  statusValidators,
  serviceIdValidator,
  handleValidationErrors,
} = require("../validators/serviceValidators");

const router = express.Router();
const canMutate = authorizeRoles("Admin", "Engineer");
const serviceHistoryIdValidator = [
  param("serviceId").isMongoId().withMessage("Service ID is invalid"),
];

router.get("/", authenticate, listServices);
router.get(
  "/:serviceId/deployments",
  authenticate,
  serviceHistoryIdValidator,
  handleValidationErrors,
  listServiceDeployments
);
router.get(
  "/:serviceId/incidents",
  authenticate,
  serviceHistoryIdValidator,
  handleValidationErrors,
  listServiceIncidents
);
router.post(
  "/",
  authenticate,
  canMutate,
  createServiceValidators,
  handleValidationErrors,
  createService
);
router.patch(
  "/:id/status",
  authenticate,
  canMutate,
  serviceIdValidator,
  statusValidators,
  handleValidationErrors,
  updateServiceStatus
);
router.patch(
  "/:id/archive",
  authenticate,
  canMutate,
  serviceIdValidator,
  handleValidationErrors,
  archiveService
);
router.patch(
  "/:id",
  authenticate,
  canMutate,
  serviceIdValidator,
  updateServiceValidators,
  handleValidationErrors,
  updateService
);
router.get(
  "/:id",
  authenticate,
  serviceIdValidator,
  handleValidationErrors,
  getService
);

module.exports = router;
