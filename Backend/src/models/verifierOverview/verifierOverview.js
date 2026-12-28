const db = require("../../../db");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Created once. Building a formatter per date is slow on large lists.
const INDIA_DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function indiaDay(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return INDIA_DAY_FORMAT.format(date);
}

function inRange(day, from, to) {
  return Boolean(day && day >= from && day <= to);
}

function groupBy(rows, key) {
  const map = new Map();
  rows.forEach((row) => {
    const id = Number(row[key]);
    const list = map.get(id);
    if (list) list.push(row);
    else map.set(id, [row]);
  });
  return map;
}

function isManager(user) {
  return String(user?.role_name || "")
    .toUpperCase()
    .includes("MANAGER");
}

function isVerifierImage(row) {
  return (
    row.uploader_type === "field_verifiers" &&
    row.media_type === "image" &&
    Number(row.status) !== 4
  );
}

function isValidImage(row) {
  return (
    isVerifierImage(row) &&
    !row.deleted_at &&
    (Number(row.status) === 0 || Number(row.status) === 1)
  );
}

function laterDay(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return a >= b ? a : b;
}

function assignedDate(orderHistory, verifierName, nameIsUnique) {
  const rows = orderHistory
    .slice()
    .sort((a, b) => new Date(b.changed_at) - new Date(a.changed_at) || b.id - a.id);

  if (nameIsUnique && verifierName) {
    const named = rows.find((row) => {
      const extra = String(row.activity_extra || "");
      return (
        extra.includes("FIELD VERIFIER changed from") &&
        extra.includes(`to "${verifierName}"`)
      );
    });
    if (named) return indiaDay(named.changed_at);
  }

  const status6 = rows.find((row) => Number(row.status_id) === 6);
  if (status6) return indiaDay(status6.changed_at);

  const oldLine = rows.find((row) => {
    const extra = String(row.activity_extra || "");
    return (
      extra === "Field Verifier Assigned" ||
      extra === "Order Assigned to Field Verifier"
    );
  });
  if (oldLine) return indiaDay(oldLine.changed_at);
  return null;
}

function doneStretchStart(images) {
  const relevant = images.filter(isVerifierImage);
  const currentValid = relevant.filter(isValidImage);
  if (!currentValid.length) return null;

  const invalidSibling = relevant.some((row) => !isValidImage(row));
  const reapproveOnly =
    invalidSibling &&
    currentValid.every(
      (row) =>
        Number(row.status) === 1 &&
        row.updated_at &&
        new Date(row.updated_at) > new Date(row.created_at)
    );
  if (reapproveOnly) {
    const days = currentValid
      .map((row) => indiaDay(row.updated_at))
      .filter(Boolean)
      .sort();
    return days[0] || null;
  }

  const events = [];
  relevant.forEach((row) => {
    events.push({ t: new Date(row.created_at).getTime(), delta: 1 });
    if (!isValidImage(row)) {
      const end = row.deleted_at || row.updated_at || row.created_at;
      events.push({ t: new Date(end).getTime(), delta: -1 });
    }
  });
  events.sort((a, b) => a.t - b.t || b.delta - a.delta);

  let count = 0;
  let stretchStart = null;
  events.forEach((event) => {
    const before = count;
    count += event.delta;
    if (before <= 0 && count > 0) stretchStart = event.t;
  });
  return stretchStart ? indiaDay(new Date(stretchStart)) : indiaDay(currentValid[0].created_at);
}

function emptyTotals() {
  return {
    assigned: 0,
    done: 0,
    km: 0,
    extra: 0,
    total: 0,
    paid: 0,
    pending: 0,
    images: 0,
  };
}

function addDetail(map, day, key, amount) {
  if (!day) return;
  if (!map[day]) {
    map[day] = { date: day, assigned: 0, done: 0, km: 0, extra: 0, total: 0, images: 0 };
  }
  map[day][key] += amount;
}

function hasWork(totals) {
  return ["assigned", "done", "km", "extra", "total", "paid", "pending", "images"].some(
    (key) => Number(totals[key] || 0) !== 0
  );
}

async function loadScope(user, verifierId) {
  const verifierQuery = db("field_verifiers").select(
    "id",
    "name",
    "created_by",
    "is_active",
    "deleted_at"
  );
  if (isManager(user)) verifierQuery.where("created_by", user.id);
  if (verifierId) verifierQuery.where("id", verifierId);
  const verifiers = await verifierQuery;
  // Name uniqueness is global, not only the manager's list.
  const allNames = await db("field_verifiers").select("name");
  const globalCounts = {};
  allNames.forEach((row) => {
    const key = String(row.name || "");
    globalCounts[key] = (globalCounts[key] || 0) + 1;
  });

  const verifierIds = verifiers.map((row) => row.id);
  const scopedOrders = () =>
    db("orders").whereNull("deleted_at").whereIn("field_verifier_id", verifierIds);

  const [orders, history, payments, media] = verifierIds.length
    ? await Promise.all([
        scopedOrders().select("id", "field_verifier_id"),
        // Only the lines assignedDate() can use.
        db("order_status_history")
          .whereIn("order_id", scopedOrders().select("id"))
          .where((query) =>
            query
              .where("status_id", 6)
              .orWhere("activity_extra", "like", "%FIELD VERIFIER changed from%")
              .orWhereIn("activity_extra", [
                "Field Verifier Assigned",
                "Order Assigned to Field Verifier",
              ])
          )
          .select("id", "order_id", "status_id", "activity_extra", "changed_at"),
        db("order_verifier_payments")
          .whereIn("order_id", scopedOrders().select("id"))
          .select("order_id", "km", "extra", "total", "status", "created_at"),
        // Deleted and rejected images are needed for the Done date.
        db("order_media_image_video")
          .whereIn("order_id", scopedOrders().select("id"))
          .where({ uploader_type: "field_verifiers", media_type: "image" })
          .select(
            "id",
            "order_id",
            "uploader_type",
            "media_type",
            "status",
            "created_at",
            "updated_at",
            "deleted_at"
          ),
      ])
    : [[], [], [], []];

  return {
    verifiers,
    ordersByVerifier: groupBy(orders, "field_verifier_id"),
    historyByOrder: groupBy(history, "order_id"),
    paymentsByOrder: groupBy(payments, "order_id"),
    mediaByOrder: groupBy(media, "order_id"),
    globalCounts,
  };
}

function buildVerifierTotals(verifier, scope, from, to) {
  const totals = emptyTotals();
  const days = {};
  const nameIsUnique = (scope.globalCounts[String(verifier.name || "")] || 0) === 1;
  const orders = scope.ordersByVerifier.get(Number(verifier.id)) || [];

  orders.forEach((order) => {
    const orderId = Number(order.id);
    const orderHistory = scope.historyByOrder.get(orderId) || [];
    const assigned = assignedDate(orderHistory, verifier.name, nameIsUnique);
    if (inRange(assigned, from, to)) {
      totals.assigned += 1;
      addDetail(days, assigned, "assigned", 1);
    }

    const payment = (scope.paymentsByOrder.get(orderId) || [])[0];
    const paymentDay = payment ? indiaDay(payment.created_at) : null;
    if (payment && inRange(paymentDay, from, to)) {
      const km = Number(payment.km) || 0;
      const extra = Number(payment.extra) || 0;
      const total = Number(payment.total) || 0;
      totals.km += km;
      totals.extra += extra;
      totals.total += total;
      addDetail(days, paymentDay, "km", km);
      addDetail(days, paymentDay, "extra", extra);
      addDetail(days, paymentDay, "total", total);
      if (payment.status === "Paid") totals.paid += total;
      if (payment.status === "Pending") totals.pending += total;
    }

    const images = scope.mediaByOrder.get(orderId) || [];
    images.forEach((row) => {
      if (!isVerifierImage(row) || row.deleted_at) return;
      const day = indiaDay(row.created_at);
      if (!inRange(day, from, to)) return;
      totals.images += 1;
      addDetail(days, day, "images", 1);
    });

    if (payment && images.some(isValidImage)) {
      const doneDay = laterDay(paymentDay, doneStretchStart(images));
      if (inRange(doneDay, from, to)) {
        totals.done += 1;
        addDetail(days, doneDay, "done", 1);
      }
    }
  });

  return { totals, days };
}

function parseRange(from, to) {
  if (!DATE_RE.test(String(from || "")) || !DATE_RE.test(String(to || ""))) {
    const err = new Error("From and To dates are required");
    err.statusCode = 400;
    throw err;
  }
  if (from > to) {
    const err = new Error("From date cannot be after To date");
    err.statusCode = 400;
    throw err;
  }
}

const verifierOverview = {
  list: async (user, from, to) => {
    parseRange(from, to);
    const scope = await loadScope(user);
    return scope.verifiers
      .map((verifier) => {
        const { totals } = buildVerifierTotals(verifier, scope, from, to);
        return {
          id: verifier.id,
          name: verifier.name,
          ...totals,
        };
      })
      .filter((row) => hasWork(row))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  },

  detail: async (user, verifierId, from, to) => {
    parseRange(from, to);
    const verifier = await db("field_verifiers").where({ id: verifierId }).first();
    if (!verifier) {
      const err = new Error("Verifier not found");
      err.statusCode = 404;
      throw err;
    }
    if (isManager(user) && Number(verifier.created_by) !== Number(user.id)) {
      const err = new Error("Forbidden");
      err.statusCode = 403;
      throw err;
    }
    const scope = await loadScope(user, verifier.id);
    const scoped = scope.verifiers.find((row) => Number(row.id) === Number(verifierId));
    if (!scoped) {
      const err = new Error("Forbidden");
      err.statusCode = 403;
      throw err;
    }
    const { days } = buildVerifierTotals(scoped, scope, from, to);
    return {
      id: scoped.id,
      name: scoped.name,
      rows: Object.values(days)
        .filter((row) => hasWork(row))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  },
};

module.exports = verifierOverview;
