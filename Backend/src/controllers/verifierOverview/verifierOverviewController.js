const VerifierOverview = require("../../models/verifierOverview/verifierOverview");
const { BadRequestError, NotFoundError, AppError } = require("../../utils/customErrors");

function sendModelError(err, next) {
  if (err.statusCode === 400) return next(new BadRequestError(err.message));
  if (err.statusCode === 404) return next(new NotFoundError(err.message));
  if (err.statusCode === 403) return next(new AppError(err.message, 403));
  return next(err);
}

exports.list = async (req, res, next) => {
  try {
    const rows = await VerifierOverview.list(req.user, req.query.from, req.query.to);
    res.json(rows);
  } catch (err) {
    sendModelError(err, next);
  }
};

exports.detail = async (req, res, next) => {
  try {
    const data = await VerifierOverview.detail(
      req.user,
      req.params.id,
      req.query.from,
      req.query.to
    );
    res.json(data);
  } catch (err) {
    sendModelError(err, next);
  }
};
