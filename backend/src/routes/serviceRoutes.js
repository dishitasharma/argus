const express = require("express");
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
const {
  createServiceValidators,
  updateServiceValidators,
  statusValidators,
  serviceIdValidator,
  handleValidationErrors,
} = require("../validators/serviceValidators");

const router = express.Router();
const canMutate = authorizeRoles("Admin", "Engineer");

router.get("/", authenticate, listServices);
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
