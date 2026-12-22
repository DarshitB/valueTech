const express = require("express");
const router = express.Router();

const areaController = require("../../controllers/area/areaController");

const auth = require("../../middleware/auth"); // Middleware to check authentication
const checkPermission = require("../../middleware/permission"); // Middleware to check user permissions
const beforeUpdateLogger = require("../../middleware/beforeUpdateLogger"); // Middleware to store old data on local temporary for add activity log
const activityLogger = require("../../middleware/activityLogger"); // Middleware to log user activity

// Apply authentication middleware to all routes
router.use(auth);

// Reads: any logged-in user (verifier screens need the list). Page access is gated in the frontend by view_areas.
router.get("/", areaController.getAllByCity); // /api/areas?city_id=1
router.get("/:id", areaController.getById);
router.post(
  "/",
  checkPermission("add_areas"),
  activityLogger("areas", (req, res) => res.locals.newRecordId),
  areaController.create
);
router.put(
  "/:id",
  checkPermission("edit_areas"),
  beforeUpdateLogger("areas", (req) => req.params.id),
  activityLogger("areas", (req) => req.params.id),
  areaController.update
);
router.delete(
  "/:id",
  checkPermission("delete_areas"),
  beforeUpdateLogger("areas", (req) => req.params.id),
  activityLogger("areas", (req) => req.params.id),
  areaController.softDelete
);

module.exports = router;
