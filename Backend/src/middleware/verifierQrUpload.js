const multer = require("multer");
const { BadRequestError } = require("../utils/customErrors");
const { MAX_QR_CODES } = require("../models/fieldVerifier/verifierQrCodes");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: MAX_QR_CODES },
}).array("qr_files");

const MESSAGES = {
  LIMIT_FILE_SIZE: "Each QR image must be 5 MB or smaller.",
  LIMIT_FILE_COUNT: `A verifier can have at most ${MAX_QR_CODES} QR codes.`,
};

// With QR images the form comes as multipart: `data` holds the usual JSON body.
// A plain JSON request passes through unchanged.
module.exports = (req, res, next) => {
  if (!req.is("multipart/form-data")) return next();
  upload(req, res, (err) => {
    if (err) {
      return next(
        new BadRequestError(MESSAGES[err.code] || "QR images could not be read.")
      );
    }
    try {
      const body = JSON.parse(req.body?.data);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
      req.body = body;
    } catch {
      return next(new BadRequestError("Verifier form data is not valid."));
    }
    next();
  });
};
