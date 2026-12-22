const db = require("../../../db");

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  return Number(value);
}

function toDateOnly(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    order_id: row.order_id,
    field_verifier_id: row.field_verifier_id,
    km: toNumber(row.km),
    rate: toNumber(row.rate),
    extra: toNumber(row.extra),
    total: toNumber(row.total),
    status: row.status,
    mode: row.mode,
    paid_date: toDateOnly(row.paid_date),
    reference_no: row.reference_no,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const orderVerifierPayment = {
  findByOrderId: async (orderId) => {
    const row = await db("order_verifier_payments").where({ order_id: orderId }).first();
    return formatRow(row);
  },

  saveForOrder: async (orderId, data, userId) => {
    const existing = await db("order_verifier_payments").where({ order_id: orderId }).first();
    const payload = {
      field_verifier_id: data.field_verifier_id,
      km: data.km,
      rate: data.rate,
      extra: data.extra,
      total: data.total,
      status: data.status,
      mode: data.mode,
      paid_date: data.paid_date,
      reference_no: data.reference_no,
    };

    if (!existing) {
      const [inserted] = await db("order_verifier_payments")
        .insert({
          order_id: orderId,
          ...payload,
          created_by: userId || null,
          updated_by: userId || null,
          updated_at: new Date(),
        })
        .returning("*");
      return formatRow(inserted);
    }

    const [updated] = await db("order_verifier_payments")
      .where({ order_id: orderId })
      .update({
        ...payload,
        updated_by: userId || null,
        updated_at: new Date(),
      })
      .returning("*");
    return formatRow(updated);
  },

  syncVerifier: async (orderId, fieldVerifierId) => {
    const existing = await db("order_verifier_payments").where({ order_id: orderId }).first();
    if (!existing) return null;
    const nextId = fieldVerifierId || null;
    if ((existing.field_verifier_id || null) === nextId) return formatRow(existing);
    const [updated] = await db("order_verifier_payments")
      .where({ order_id: orderId })
      .update({
        field_verifier_id: nextId,
        updated_at: new Date(),
      })
      .returning("*");
    return formatRow(updated);
  },
};

module.exports = orderVerifierPayment;
