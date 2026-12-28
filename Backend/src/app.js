const express = require("express");
const cors = require("cors");
const path = require("path");
const errorHandler = require("./middleware/errorHandler");
const logger = require("./utils/logger");

// Auth routes
const authRoutes = require("./routes/authRoutes");

// Permissions routes
const permissionRoutes = require("./routes/permissions/permissionRoutes");
const roleRoute = require("./routes/permissions/roleRoutes");

// Bank routes
const bankRoutes = require("./routes/bank/bankRoutes");
const bankBranchRoutes = require("./routes/bank/bankBranchRoutes");

// Category routes
const categoryRoutes = require("./routes/category/categoryRoutes");
const subcategoryRoutes = require("./routes/category/subcategoryRoutes");
const childCategoryRoutes = require("./routes/category/childCategoryRoutes");

// Location routes
const cityRoutes = require("./routes/location/cityRoutes");
const areaRoutes = require("./routes/area/areaRoutes");
const stateRoutes = require("./routes/location/stateRoutes");

// User routes
const userRoutes = require("./routes/user/userRoutes");
const officerRouter = require("./routes/user/officerRouter");

// Attendance routes
const attendanceRoutes = require("./routes/attendance/attendanceRoutes");
const holidayRoutes = require("./routes/holiday/holidayRoutes");
const userLeaveRoutes = require("./routes/userLeave/userLeaveRoutes");

// Orders routes
const orderRoutes = require("./routes/orders/orderRoutes");
const orderMediaPortalRoutes = require("./routes/orders/orderMediaPortalRoutes");
const orderMediaDocumentRoutes = require("./routes/orders/orderMediaDocumentRoutes");
const collageGeneratorRoutes = require("./routes/orders/collageGeneratorRoutes");
const assetMakesOfReportsRoutes = require("./routes/orders/assetMakesOfReportsRoutes");

// Orders-Reports routes
const ordersReportsRoutes = require("./routes/orders/ordersReportsRoutes");
const customReportRoutes = require("./routes/orders/customReportRoutes");
const reportCollageUploadRoutes = require("./routes/orders/reportCollageUploadRoutes");

// Notifications routes
const notificationRoutes = require("./routes/notifications/notificationRoutes");

// Spreadsheets routes
const spreadsheetRoutes = require("./routes/spreadsheets/spreadsheetRoutes");

// Field Verifier routes
const fieldVerifierPortalOperationsRoutes = require("./routes/fieldVerifier/portalOperationsRoutes");
const verifierOverviewRoutes = require("./routes/verifierOverview/verifierOverviewRoutes");
const mobileAuthRoutes = require("./routes/fieldVerifier/authRoutes");
const mobilApis = require("./routes/fieldVerifier/mobilApi");
const orderMediaRoutes = require("./routes/fieldVerifier/orderMediaRoutes");
// End of Field Verifier routes

const app = express();

const corsOptions = {
  origin: [
    "http://localhost:3000",

    "http://sandbox.valuetechsolutions.in",
    "http://www.sandbox.valuetechsolutions.in",
    "http://valuetechsolutions.in",
    "http://www.valuetechsolutions.in",

    "https://sandbox.valuetechsolutions.in",
    "https://www.sandbox.valuetechsolutions.in",
    "https://valuetechsolutions.in",
    "https://www.valuetechsolutions.in",

    "https://new.valuetechsolutions.org",
    "http://new.valuetechsolutions.org",
  ],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Accept",
    "Origin",
    "Cache-Control",
    "X-File-Name",
  ],
  exposedHeaders: ["Content-Length", "Content-Type", "Content-Disposition"],
  credentials: true,
  preflightContinue: false,
  optionsSuccessStatus: 200,
};

// ✅ Apply CORS to all routes properly
app.use(cors(corsOptions));

// ✅ Handle OPTIONS preflight requests for all routes
app.use((req, res, next) => {
  if (req.method === "OPTIONS") {
    res.header("Access-Control-Allow-Origin", req.headers.origin);
    res.header(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    res.header(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Requested-With, Accept, Origin, Cache-Control, X-File-Name"
    );
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Max-Age", "86400"); // 24 hours
    res.status(200).end();
  } else {
    // Add security headers for all requests
    res.header("X-Content-Type-Options", "nosniff");
    res.header("X-Frame-Options", "DENY");
    res.header("X-XSS-Protection", "1; mode=block");
    next();
  }
});

// Configure body parser with larger limits for media uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Verifier payment QR images open only through the API, which checks permission.
app.use("/uploads", (req, res, next) => {
  let filePath;
  try {
    filePath = path.posix.normalize(decodeURIComponent(req.path));
  } catch {
    return next();
  }
  if (/^\/verifier-qr(\/|$)/i.test(filePath)) {
    return res.status(404).json({ message: "File not found" });
  }
  next();
});

// Serve static files from uploads folder
app.use(
  "/uploads",
  express.static(path.join(__dirname, "../uploads"), {
    setHeaders: (res, filePath) => {
      // Set appropriate headers for media files
      if (
        filePath.endsWith(".jpg") ||
        filePath.endsWith(".jpeg") ||
        filePath.endsWith(".png") ||
        filePath.endsWith(".gif")
      ) {
        res.setHeader("Content-Type", "image/" + filePath.split(".").pop());
      } else if (
        filePath.endsWith(".mp4") ||
        filePath.endsWith(".avi") ||
        filePath.endsWith(".mov")
      ) {
        res.setHeader("Content-Type", "video/" + filePath.split(".").pop());
      } else if (filePath.endsWith(".pdf")) {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "inline"); // Display in browser instead of download
      }
      // Cache media files for 1 hour
      res.setHeader("Cache-Control", "public, max-age=3600");
    },
  })
);

// Routes
app.use("/api/auth", authRoutes); // /api/auth/login
app.use("/api/roles", roleRoute);
app.use("/api/users", userRoutes);
app.use("/api/permissions", permissionRoutes);
app.use("/api/states", stateRoutes);
app.use("/api/cities", cityRoutes);
app.use("/api/areas", areaRoutes);
app.use("/api/bank", bankRoutes);
app.use("/api/bank-branch", bankBranchRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/subcategories", subcategoryRoutes);
app.use("/api/child-categories", childCategoryRoutes);
app.use("/api/officers", officerRouter);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/holidays", holidayRoutes);
app.use("/api/user-leaves", userLeaveRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/orders-reports/custom-report", customReportRoutes);
app.use("/api/orders-reports", ordersReportsRoutes);
app.use("/api/orders-reports-collages", reportCollageUploadRoutes);
app.use("/api/field-verifiers", fieldVerifierPortalOperationsRoutes);
app.use("/api/verifier-overview", verifierOverviewRoutes);
app.use("/api/order-media", orderMediaPortalRoutes);
app.use("/api/collage-generator", collageGeneratorRoutes);
app.use("/api/order-media-document", orderMediaDocumentRoutes);
app.use("/api/asset-makes-of-reports", assetMakesOfReportsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/spreadsheets", spreadsheetRoutes);

/* mobile APIs */
app.use("/api/mobile/auth", mobileAuthRoutes);
app.use("/api/mobile/", mobilApis);
app.use("/api/mobile/media", orderMediaRoutes);

app.use(errorHandler); // Error handling middleware

module.exports = app;
