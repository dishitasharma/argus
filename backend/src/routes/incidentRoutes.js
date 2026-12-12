const express = require("express");
const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorize");
const {
  createIncident,
  listIncidents,
  getIncident,
  updateIncident,
  updateIncidentAssignment,
  updateIncidentStatus,
  linkIncidentDeployment,
  unlinkIncidentDeployment,
  listIncidentDeployments,
  listIncidentTimeline,
} = require("../controllers/incidentController");
const {
  getPostmortemByIncident,
} = require("../controllers/postmortemController");
const {
  createIncidentValidators, updateIncidentValidators, listIncidentValidators, incidentIdValidator,
  assignmentValidators, statusValidators, handleValidationErrors,deploymentIdValidator,linkDeploymentValidators,
} = require("../validators/incidentValidators");
const {
  incidentIdValidator: postmortemIncidentIdValidator,
} = require("../validators/postmortemValidators");

const router = express.Router();
const canManage = authorizeRoles("Admin", "Engineer");

router.get("/", authenticate, listIncidentValidators, handleValidationErrors, listIncidents);
router.post("/", authenticate, canManage, createIncidentValidators, handleValidationErrors, createIncident);
router.patch("/:id", authenticate, canManage, incidentIdValidator, updateIncidentValidators, handleValidationErrors, updateIncident);
router.patch("/:id/assignment", authenticate, canManage, incidentIdValidator, assignmentValidators, handleValidationErrors, updateIncidentAssignment);
router.patch("/:id/status", authenticate, canManage, incidentIdValidator, statusValidators, handleValidationErrors, updateIncidentStatus);
router.post("/:id/deployments",authenticate,canManage,incidentIdValidator,linkDeploymentValidators,handleValidationErrors,linkIncidentDeployment);
router.delete("/:id/deployments/:deploymentId", authenticate, canManage, incidentIdValidator, deploymentIdValidator,handleValidationErrors,unlinkIncidentDeployment);
router.get("/:id/deployments",authenticate,incidentIdValidator,handleValidationErrors,listIncidentDeployments);
router.get("/:id/timeline",authenticate,incidentIdValidator,handleValidationErrors,listIncidentTimeline);
router.get("/:id", authenticate, incidentIdValidator, handleValidationErrors, getIncident);

module.exports = router;
