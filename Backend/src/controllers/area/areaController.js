const Area = require("../../models/area/area");
const City = require("../../models/location/city");
const verifierLocations = require("../../models/fieldVerifier/verifierLocations");
const db = require("../../../db");
const {
  NotFoundError,
  ConflictError,
  BadRequestError,
} = require("../../utils/customErrors");

// Trim, collapse repeated spaces, uppercase. No length limit (names can be addresses).
const normalizeName = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

const parseId = (value, label) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError(`${label} is invalid`);
  }
  return id;
};

// A failed request must not write an activity log entry (see activityLogger).
const fail = (res, next, err) => {
  res.locals.skipActivityLog = true;
  next(err);
};

exports.getAllByCity = async (req, res, next) => {
  try {
    const cityId = parseId(req.query.city_id, "city_id");
    const areas = await Area.findAllByCity(cityId);
    res.json(areas);
  } catch (err) {
    fail(res, next, err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const id = parseId(req.params.id, "Area id");
    const area = await Area.findById(id);
    if (!area) throw new NotFoundError("Area not found");
    res.json(area);
  } catch (err) {
    fail(res, next, err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const name = normalizeName(req.body?.name);
    if (!name) throw new BadRequestError("Area name is required");
    const cityId = parseId(req.body?.city_id, "city_id");

    const city = await City.findById(cityId);
    if (!city) throw new NotFoundError("City not found");

    const existing = await Area.findByNameAndCity(name, cityId);
    if (existing)
      throw new ConflictError(
        "Area with the same name already exists in this city"
      );

    const [created] = await Area.create({
      name,
      city_id: cityId,
      created_by: req.user.id,
      created_at: new Date(),
    });

    res.locals.newRecordId = created.id;

    const area = await Area.findById(created.id);
    res.status(201).json(area);
  } catch (err) {
    if (err.code === "23505")
      return fail(
        res,
        next,
        new ConflictError("Area with the same name already exists in this city")
      );
    fail(res, next, err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const id = parseId(req.params.id, "Area id");
    const name = normalizeName(req.body?.name);
    if (!name) throw new BadRequestError("Area name is required");

    const existing = await Area.findById(id);
    if (!existing) throw new NotFoundError("Area not found");

    const duplicate = await Area.findByNameAndCity(name, existing.city_id);
    if (duplicate && duplicate.id !== id)
      throw new ConflictError(
        "Area with the same name already exists in this city"
      );

    // Name only. An area cannot be moved to another city.
    await Area.update(id, {
      name,
      updated_by: req.user.id,
      updated_at: new Date(),
    });

    const area = await Area.findById(id);
    res.json(area);
  } catch (err) {
    if (err.code === "23505")
      return fail(
        res,
        next,
        new ConflictError("Area with the same name already exists in this city")
      );
    fail(res, next, err);
  }
};

exports.softDelete = async (req, res, next) => {
  try {
    const id = parseId(req.params.id, "Area id");

    const existing = await Area.findById(id);
    if (!existing) throw new NotFoundError("Area not found");

    await db.transaction(async (trx) => {
      await trx("areas").where({ id }).update({
        deleted_at: new Date(),
        deleted_by: req.user.id,
      });
      // Soft delete does not cascade. Drop this area from verifier locations.
      await verifierLocations.removeArea(id, trx);
    });
    res.status(204).json({ message: "Area deleted successfully." });
  } catch (err) {
    fail(res, next, err);
  }
};
