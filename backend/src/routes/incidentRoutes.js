const express = require("express");
const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorize");
const {
  createIncident, listIncidents, getIncident, updateIncident, updateIncidentAssignment,
  updateIncidentStatus,
} = require("../controllers/incidentController");
const {
  createIncidentValidators, updateIncidentValidators, listIncidentValidators, incidentIdValidator,
  assignmentValidators, statusValidators, handleValidationErrors,
} = require("../validators/incidentValidators");

const router = express.Router();
const canManage = authorizeRoles("Admin", "Engineer");

router.get("/", authenticate, listIncidentValidators, handleValidationErrors, listIncidents);
router.post("/", authenticate, canManage, createIncidentValidators, handleValidationErrors, createIncident);
router.patch("/:id", authenticate, canManage, incidentIdValidator, updateIncidentValidators, handleValidationErrors, updateIncident);
router.patch("/:id/assignment", authenticate, canManage, incidentIdValidator, assignmentValidators, handleValidationErrors, updateIncidentAssignment);
router.patch("/:id/status", authenticate, canManage, incidentIdValidator, statusValidators, handleValidationErrors, updateIncidentStatus);
router.get("/:id", authenticate, incidentIdValidator, handleValidationErrors, getIncident);

module.exports = router;
