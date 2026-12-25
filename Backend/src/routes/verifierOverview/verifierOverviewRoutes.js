const express = require("express");
const router = express.Router();
const auth = require("../../middleware/auth");
const checkPermission = require("../../middleware/permission");
const controller = require("../../controllers/verifierOverview/verifierOverviewController");

router.use(auth);
router.use(checkPermission("view_verifier_overview"));

router.get("/", controller.list);
router.get("/:id", controller.detail);

module.exports = router;
