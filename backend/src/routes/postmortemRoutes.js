
const express = require("express");
const authenticate = require("../middleware/authenticate");
const authorizeRoles = require("../middleware/authorize");
const {
  createCorrectiveAction,
  listCorrectiveActions,
} = require("../controllers/correctiveActionController");

const {
  postmortemIdValidator: actionPostmortemIdValidator,
  createActionValidators,
} = require("../validators/correctiveActionValidators");

const {
  createPostmortem,
  listPostmortems,
  getPostmortem,
  getPostmortemByIncident,
  updatePostmortem,
  updatePostmortemStatus,
} = require("../controllers/postmortemController");

const {
  incidentIdValidator: postmortemIncidentIdValidator,
  postmortemIdValidator,
  createPostmortemValidators,
  updatePostmortemValidators,
  postmortemStatusValidators,
  listPostmortemValidators,
} = require("../validators/postmortemValidators");

const { handleValidationErrors } = require("../validators/incidentValidators");

const router = express.Router();
const canManage = authorizeRoles("Admin", "Engineer");

// Read operations
router.get("/", authenticate, listPostmortemValidators, handleValidationErrors, listPostmortems);
router.get(
  "/incident/:incidentId",
  authenticate,
  postmortemIncidentIdValidator,
  handleValidationErrors,
  getPostmortemByIncident
);
router.post(
  "/:postmortemId/actions",
  authenticate,
  canManage,
  actionPostmortemIdValidator,
  createActionValidators,
  handleValidationErrors,
  createCorrectiveAction
);

router.get(
  "/:postmortemId/actions",
  authenticate,
  actionPostmortemIdValidator,
  handleValidationErrors,
  listCorrectiveActions
);
router.get("/:id", authenticate, postmortemIdValidator, handleValidationErrors, getPostmortem);

// Create and update operations
router.post("/", authenticate, canManage, createPostmortemValidators, handleValidationErrors, createPostmortem);
router.patch("/:id/status", authenticate, canManage, postmortemIdValidator, postmortemStatusValidators, handleValidationErrors, updatePostmortemStatus);
router.get(
  "/:incidentId/postmortem",
  authenticate,
  postmortemIncidentIdValidator,
  handleValidationErrors,
  getPostmortemByIncident
);
router.patch("/:id", authenticate, canManage, postmortemIdValidator, updatePostmortemValidators, handleValidationErrors, updatePostmortem);

module.exports = router;
