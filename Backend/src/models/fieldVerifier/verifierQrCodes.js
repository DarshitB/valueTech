const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");
const db = require("../../../db");
const { BadRequestError } = require("../../utils/customErrors");

const TABLE = "field_verifier_qr_codes";
const MAX_QR_CODES = 10;
const QR_ROOT = path.join(__dirname, "../../../uploads/verifier-qr");

const TYPES = {
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
};

const folderOf = (verifierId) => path.join(QR_ROOT, String(Number(verifierId)));

// Reads the real image type. The file name and browser type can be wrong.
const checkFiles = (files) =>
  Promise.all(
    (files || []).map(async (file) => {
      let type = null;
      try {
        type = TYPES[(await sharp(file.buffer).metadata()).format];
      } catch {
        type = null;
      }
      if (!type) {
        throw new BadRequestError(
          `${file.originalname} is not a valid JPG, PNG, or WEBP image.`
        );
      }
      return { buffer: file.buffer, ...type };
    })
  );

const parseRemovedIds = (value) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((id) => !Number.isInteger(Number(id)))) {
    throw new BadRequestError("Removed QR codes are not valid.");
  }
  return [...new Set(value.map(Number))];
};

const deleteFiles = async (verifierId, fileNames) => {
  for (const name of fileNames) {
    try {
      await fs.promises.unlink(path.join(folderOf(verifierId), name));
    } catch (err) {
      if (err.code !== "ENOENT") {
        console.error("Failed to delete verifier QR file:", err.message);
      }
    }
  }
};

// Runs inside the verifier save. `written` collects new file names, so the
// caller can delete them if the save fails. Returns the removed file names,
// which must be deleted only after the save is committed.
const applyChanges = async (
  { verifierId, images, removedIds, userId, written },
  trx
) => {
  if (!images.length && !removedIds.length) return [];
  // Two saves at the same time must not pass the limit together.
  await trx("field_verifiers").where({ id: verifierId }).forUpdate().first("id");

  const removed = removedIds.length
    ? await trx(TABLE)
        .where({ field_verifier_id: verifierId })
        .whereIn("id", removedIds)
        .del()
        .returning("file_name")
    : [];

  if (images.length) {
    const { count } = await trx(TABLE)
      .where({ field_verifier_id: verifierId })
      .count("* as count")
      .first();
    if (Number(count) + images.length > MAX_QR_CODES) {
      throw new BadRequestError(
        `A verifier can have at most ${MAX_QR_CODES} QR codes.`
      );
    }
    await fs.promises.mkdir(folderOf(verifierId), { recursive: true });
    for (const image of images) {
      const fileName = `${crypto.randomUUID()}.${image.ext}`;
      written.push(fileName);
      await fs.promises.writeFile(
        path.join(folderOf(verifierId), fileName),
        image.buffer
      );
      await trx(TABLE).insert({
        field_verifier_id: verifierId,
        file_name: fileName,
        mime_type: image.mime,
        created_by: userId || null,
      });
    }
  }
  return removed.map((row) => row.file_name);
};

const listIds = (verifierId) =>
  db(TABLE).where({ field_verifier_id: verifierId }).orderBy("id").select("id");

// Returns false when this verifier has no such QR code.
const sendFile = async (res, verifierId, qrId) => {
  if (!/^\d{1,9}$/.test(String(qrId))) return false;
  const row = await db(TABLE)
    .where({ id: qrId, field_verifier_id: verifierId })
    .first();
  if (!row) return false;
  const filePath = path.join(folderOf(verifierId), row.file_name);
  if (!fs.existsSync(filePath)) return false;
  res.set({ "Content-Type": row.mime_type, "Cache-Control": "private, no-store" });
  res.send(await fs.promises.readFile(filePath));
  return true;
};

module.exports = {
  MAX_QR_CODES,
  checkFiles,
  parseRemovedIds,
  applyChanges,
  deleteFiles,
  listIds,
  sendFile,
};
