const FieldVerifier = require("../../models/fieldVerifier/portal_operations");
const verifierLocations = require("../../models/fieldVerifier/verifierLocations");
const verifierQrCodes = require("../../models/fieldVerifier/verifierQrCodes");
const User = require("../../models/user/user");
const City = require("../../models/location/city");
const db = require("../../../db");
const bcrypt = require("bcrypt");
const {
  NotFoundError,
  ConflictError,
  BadRequestError,
} = require("../../utils/customErrors");

const locationKey = (cityId, areaId) => `${cityId}:${areaId || ""}`;

// Optional KM rate: empty is null. Otherwise 0 to 99999.99, max 2 decimals.
const parseKmRate = (value) => {
  if (value === undefined) return undefined;
  if (value === null || String(value).trim() === "") return null;
  const raw = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw new BadRequestError(
      "KM rate must be a number from 0 to 99999.99, with up to 2 decimals."
    );
  }
  const num = Number(raw);
  if (num < 0 || num > 99999.99) {
    throw new BadRequestError(
      "KM rate must be a number from 0 to 99999.99, with up to 2 decimals."
    );
  }
  return raw;
};

const attachLocations = async (rows) => {
  const list = Array.isArray(rows) ? rows : [rows];
  const map = await verifierLocations.getForVerifiers(
    list.filter(Boolean).map((r) => r.id)
  );
  const out = list.map((row) => {
    if (!row) return row;
    return {
      ...row,
      km_rate: row.km_rate ?? null,
      locations: map[row.id] || [],
    };
  });
  return Array.isArray(rows) ? out : out[0];
};

const cityNameOf = async (cityId) => {
  if (!cityId) return null;
  const city = await City.findById(cityId);
  return city?.name || null;
};

// Resolve locations for create/update.
// locations sent: use them. Missing on update: keep saved. Old caller with only city_id: one whole city.
const resolveLocations = async (body, { isUpdate, existingLocations }, trx) => {
  if (body.locations !== undefined) {
    const saved = new Set(
      (existingLocations || []).map((l) => locationKey(l.city_id, l.area_id))
    );
    return verifierLocations.normalize(body.locations, trx, saved);
  }
  if (isUpdate) {
    if (body.city_id !== undefined && body.city_id !== null && body.city_id !== "") {
      return verifierLocations.normalize(
        [{ city_id: body.city_id, area_id: null }],
        trx
      );
    }
    return null; // keep saved
  }
  if (body.city_id !== undefined && body.city_id !== null && body.city_id !== "") {
    return verifierLocations.normalize(
      [{ city_id: body.city_id, area_id: null }],
      trx
    );
  }
  return []; // backend allows empty; frontend requires at least one
};

// Get all field verifiers (not soft-deleted) with role-based filtering
exports.getAll = async (req, res, next) => {
  try {
    const verifiers = await FieldVerifier.findAll(req.user);
    res.json(await attachLocations(verifiers));
  } catch (err) {
    next(err);
  }
};

// Picker: paged cities and areas
exports.locationOptions = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    let limit = Number(req.query.limit) || 30;
    if (!Number.isInteger(limit) || limit < 1) limit = 30;
    if (limit > 100) limit = 100;
    const result = await verifierLocations.searchOptions({
      search: req.query.search || "",
      page,
      limit,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// Get field verifier by ID with role-based filtering
exports.getById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const verifier = await FieldVerifier.findById(id, req.user);
    if (!verifier) throw new NotFoundError("Field Verifier not found");
    res.json(await attachLocations(verifier));
  } catch (err) {
    next(err);
  }
};

// Saved values the edit form needs but the list does not send
exports.getEditDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const verifier = await FieldVerifier.findById(id, req.user); // manager sees own only
    if (!verifier) throw new NotFoundError("Field Verifier not found");
    res.json({
      ...(await FieldVerifier.findBankDetails(id)),
      qr_codes: await verifierQrCodes.listIds(id),
    });
  } catch (err) {
    next(err);
  }
};

exports.getQrCodeFile = async (req, res, next) => {
  try {
    const { id, qrId } = req.params;
    const verifier = await FieldVerifier.findById(id, req.user); // manager sees own only
    if (!verifier) throw new NotFoundError("Field Verifier not found");
    if (!(await verifierQrCodes.sendFile(res, verifier.id, qrId))) {
      throw new NotFoundError("QR code not found");
    }
  } catch (err) {
    next(err);
  }
};

// Check if mobile already exists
exports.findByMobile = async (req, res) => {
  try {
    const { mobile } = req.body;

    if (!mobile || mobile.trim() === "") {
      throw new BadRequestError("Mobile number is required.");
    }

    const verifier = await FieldVerifier.findByMobile(mobile);

    if (verifier) {
      return res.status(200).json({ exists: true });
    } else {
      return res.status(200).json({ exists: false });
    }
  } catch (err) {
    console.error("Error in findByMobile:", err);
    return res.status(500).json({ message: "Server error." });
  }
};

// Check if username already exists
exports.checkUsernameExistence = async (req, res) => {
  try {
    const { username } = req.body;

    if (!username || username.trim() === "") {
      throw new BadRequestError("Username is required.");
    }

    const verifier = await FieldVerifier.findByUsername(username);

    if (verifier) {
      return res.status(200).json({ exists: true });
    } else {
      return res.status(200).json({ exists: false });
    }
  } catch (err) {
    console.error("Error in checkUsernameExistence:", err);
    return res.status(500).json({ message: "Server error." });
  }
};

// Create a new field verifier
exports.create = async (req, res, next) => {
  const writtenQrFiles = [];
  let newVerifierId = null;
  try {
    const {
      name,
      username,
      mobile,
      password,
      upi_id,
      bank_name,
      verifier_name_in_bank,
      bank_address,
      bank_account_type,
      bank_account_number,
      bank_IFSC_code,
      created_by,
    } = req.body;

    if (!name || !username || !mobile || !password) {
      throw new BadRequestError(
        "Name, mobile, username, and password are required."
      );
    }

    const kmRate = parseKmRate(
      req.body.km_rate === undefined ? null : req.body.km_rate
    );

    // Check if username already exists
    const existingUsername = await FieldVerifier.findByUsername(username);
    if (existingUsername) {
      throw new ConflictError("username already exists.");
    }

    // Check if mobile already exists
    const existingMobile = await FieldVerifier.findByMobile(mobile);
    if (existingMobile) {
      throw new ConflictError("Mobile number already exists.");
    }

    const qrImages = await verifierQrCodes.checkFiles(req.files);
    const hash = await bcrypt.hash(password, 10);

    const verifierId = await db.transaction(async (trx) => {
      const rows = await resolveLocations(req.body, { isUpdate: false }, trx);

      const [verifier] = await FieldVerifier.create(
        {
          name,
          username,
          mobile,
          password: hash,
          city_id: null,
          upi_id,
          km_rate: kmRate,
          bank_name,
          verifier_name_in_bank,
          bank_address,
          bank_account_type,
          bank_account_number,
          bank_IFSC_code,
          created_by:
            created_by !== undefined && created_by !== null
              ? created_by
              : req.user?.id,
          created_at: new Date(),
        },
        trx
      );

      await verifierLocations.replaceForVerifier(verifier.id, rows, trx);
      const cityId = await verifierLocations.computeCityId(
        verifier.id,
        null,
        trx
      );
      await FieldVerifier.update(verifier.id, { city_id: cityId }, trx);
      newVerifierId = verifier.id;
      await verifierQrCodes.applyChanges(
        {
          verifierId: verifier.id,
          images: qrImages,
          removedIds: [],
          userId: req.user?.id,
          written: writtenQrFiles,
        },
        trx
      );
      return verifier.id;
    });
    writtenQrFiles.length = 0; // saved, keep the files

    res.locals.newRecordId = verifierId;

    const verifier = await db("field_verifiers").where({ id: verifierId }).first();
    const creator = await User.findById(verifier.created_by);
    const { password: _, ...safeData } = verifier;

    const enriched = await attachLocations({
      ...safeData,
      city_name: await cityNameOf(verifier.city_id),
      created_by: creator?.name || null,
    });

    res.status(201).json(enriched);
  } catch (err) {
    await verifierQrCodes.deleteFiles(newVerifierId, writtenQrFiles);
    if (err.code === "23505") {
      return next(new ConflictError("Username or mobile already exists."));
    }
    next(err);
  }
};

// Update field verifier
exports.update = async (req, res, next) => {
  const writtenQrFiles = [];
  try {
    const { id } = req.params;
    const {
      name,
      username,
      mobile,
      password,
      upi_id,
      is_active,
      bank_name,
      verifier_name_in_bank,
      bank_address,
      bank_account_type,
      bank_account_number,
      bank_IFSC_code,
      created_by,
    } = req.body;

    const existing = await FieldVerifier.findById(id, req.user);
    if (!existing) throw new NotFoundError("Field Verifier not found");

    const kmRate = parseKmRate(req.body.km_rate);

    // Check if username is being changed and if the new username already exists
    if (username && username !== existing.username) {
      const usernameExists = await FieldVerifier.findByUsername(username);
      if (usernameExists && usernameExists.id !== id) {
        throw new ConflictError("username already exists.");
      }
    }

    // Check if mobile is being changed and if the new mobile already exists
    if (mobile && mobile !== existing.mobile) {
      const mobileExists = await FieldVerifier.findByMobile(mobile);
      if (mobileExists && mobileExists.id !== id) {
        throw new ConflictError("Mobile number already exists.");
      }
    }

    const existingLocations =
      (await verifierLocations.getForVerifiers([Number(id)]))[Number(id)] || [];

    const updatedData = {
      name,
      username,
      mobile,
      upi_id,
      is_active,
      bank_name,
      verifier_name_in_bank,
      bank_address,
      bank_account_type,
      bank_account_number,
      bank_IFSC_code,
      updated_by: req.user?.id,
      updated_at: new Date(),
    };
    if (kmRate !== undefined) updatedData.km_rate = kmRate;

    // Only update created_by when explicitly provided and non-null
    if (created_by !== undefined && created_by !== null) {
      updatedData.created_by = created_by;
    }

    const qrImages = await verifierQrCodes.checkFiles(req.files);
    const removedQrIds = verifierQrCodes.parseRemovedIds(req.body.removed_qr_ids);

    if (password) {
      updatedData.password = await bcrypt.hash(password, 10);
    }

    const removedQrFiles = await db.transaction(async (trx) => {
      const rows = await resolveLocations(
        req.body,
        { isUpdate: true, existingLocations },
        trx
      );
      await FieldVerifier.update(id, updatedData, trx);
      if (rows !== null) {
        await verifierLocations.replaceForVerifier(id, rows, trx);
      }
      const current = await trx("field_verifiers").where({ id }).first("city_id");
      const cityId = await verifierLocations.computeCityId(
        id,
        current?.city_id,
        trx
      );
      await FieldVerifier.update(id, { city_id: cityId }, trx);
      return verifierQrCodes.applyChanges(
        {
          verifierId: existing.id,
          images: qrImages,
          removedIds: removedQrIds,
          userId: req.user?.id,
          written: writtenQrFiles,
        },
        trx
      );
    });
    writtenQrFiles.length = 0; // saved, keep the files
    await verifierQrCodes.deleteFiles(existing.id, removedQrFiles);

    const [updated] = await db("field_verifiers").where({ id }).select("*");

    const creator = await User.findById(updated.created_by);
    const editor = await User.findById(updated.updated_by);

    // Destructure password out to avoid exposing it
    const { password: _, ...safeData } = updated;

    const enriched = await attachLocations({
      ...safeData,
      city_name: await cityNameOf(updated.city_id),
      created_by: creator?.name || null,
      updated_by: editor?.name || null,
    });

    res.json(enriched);
  } catch (err) {
    await verifierQrCodes.deleteFiles(req.params.id, writtenQrFiles);
    if (err.code === "23505") {
      return next(new ConflictError("Username or mobile already exists."));
    }
    next(err);
  }
};

// Toggle is_active field
exports.toggleActiveStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await FieldVerifier.findById(id, req.user);
    if (!existing) throw new NotFoundError("Field Verifier not found");

    const [updated] = await FieldVerifier.toggleActiveStatus(id);

    const editor = await User.findById(req.user?.id);
    const creator = await User.findById(updated.created_by);

    const { password: _, ...safeData } = updated;

    const enriched = await attachLocations({
      ...safeData,
      city_name: await cityNameOf(updated.city_id),
      created_by: creator?.name || null,
      updated_by: editor?.name || null,
    });

    res.json(enriched);
  } catch (err) {
    next(err);
  }
};

// Soft delete field verifier
exports.softDelete = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await FieldVerifier.findById(id, req.user);
    if (!existing) throw new NotFoundError("Field Verifier not found");

    await FieldVerifier.softDelete(id, req.user.id);

    res.status(204).json({ message: "Field Verifier deleted successfully." });
  } catch (err) {
    next(err);
  }
};

// Get all login records
exports.getAllLogins = async (req, res, next) => {
  try {
    const logins = await FieldVerifier.findAllLogins();
    res.json(logins);
  } catch (err) {
    next(err);
  }
};

// Get login record by ID
exports.getLoginById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const login = await FieldVerifier.findLoginById(id);
    if (!login) throw new NotFoundError("Login record not found");

    res.json(login);
  } catch (err) {
    next(err);
  }
};

// Soft delete login record
exports.softDeleteLogin = async (req, res, next) => {
  try {
    const { id } = req.params;

    const login = await FieldVerifier.findLoginById(id);
    if (!login) throw new NotFoundError("Login record not found");

    await FieldVerifier.softDeleteLogin(id, req.user.id);

    res.status(204).json({ message: "Login deleted successfully." });
  } catch (err) {
    next(err);
  }
};
