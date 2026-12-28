const db = require("../../../db");
const { BadRequestError } = require("../../utils/customErrors");

// All functions accept an optional transaction (trx). Without it they use the normal connection.
const conn = (trx) => trx || db;

const keyOf = (cityId, areaId) => `${cityId}:${areaId || ""}`;

const verifierLocations = {
  // { [verifierId]: [{ city_id, area_id, state_name, city_name, area_name, label, inactive }] }
  getForVerifiers: async (verifierIds, trx) => {
    const map = {};
    if (!verifierIds.length) return map;

    const rows = await conn(trx)("field_verifier_locations as l")
      .join("cities", "l.city_id", "cities.id")
      .leftJoin("states", "cities.state_id", "states.id")
      .leftJoin("areas", "l.area_id", "areas.id")
      .whereIn("l.field_verifier_id", verifierIds)
      .select(
        "l.field_verifier_id",
        "l.city_id",
        "l.area_id",
        "states.name as state_name",
        "cities.name as city_name",
        "cities.is_active as city_active",
        "cities.deleted_at as city_deleted_at",
        "areas.name as area_name",
        "areas.is_active as area_active",
        "areas.deleted_at as area_deleted_at"
      )
      .orderByRaw(
        "LOWER(cities.name) asc, l.city_id asc, areas.name asc nulls first"
      );

    for (const r of rows) {
      const inactive =
        !r.city_active ||
        !!r.city_deleted_at ||
        (r.area_id !== null && (!r.area_active || !!r.area_deleted_at));
      (map[r.field_verifier_id] ||= []).push({
        city_id: r.city_id,
        area_id: r.area_id,
        state_name: r.state_name,
        city_name: r.city_name,
        area_name: r.area_name,
        label: r.area_id ? `${r.city_name}, ${r.area_name}` : r.city_name,
        inactive,
      });
    }
    return map;
  },

  // Validates picks. Throws BadRequestError on bad input.
  // Returns clean rows: whole city wins over its own areas.
  // alreadySaved: keys "cityId:areaId" that may be kept even if later deactivated.
  normalize: async (locations, trx, alreadySaved = new Set()) => {
    if (!Array.isArray(locations)) {
      throw new BadRequestError("Locations must be a list.");
    }

    const picks = locations.map((l) => {
      const cityId = Number(l?.city_id);
      const areaId =
        l?.area_id === null || l?.area_id === undefined || l?.area_id === ""
          ? null
          : Number(l.area_id);
      if (!Number.isInteger(cityId) || cityId <= 0) {
        throw new BadRequestError("Invalid city in locations.");
      }
      if (areaId !== null && (!Number.isInteger(areaId) || areaId <= 0)) {
        throw new BadRequestError("Invalid area in locations.");
      }
      return { city_id: cityId, area_id: areaId };
    });

    const cityIds = [...new Set(picks.map((p) => p.city_id))];
    const areaIds = [
      ...new Set(picks.filter((p) => p.area_id).map((p) => p.area_id)),
    ];

    const cities = cityIds.length
      ? await conn(trx)("cities")
          .whereIn("id", cityIds)
          .whereNull("deleted_at")
          .select("id", "is_active")
      : [];
    const cityById = new Map(cities.map((c) => [c.id, c]));

    const areas = areaIds.length
      ? await conn(trx)("areas")
          .whereIn("id", areaIds)
          .whereNull("deleted_at")
          .select("id", "city_id", "is_active")
      : [];
    const areaById = new Map(areas.map((a) => [a.id, a]));

    for (const p of picks) {
      const city = cityById.get(p.city_id);
      if (!city) {
        throw new BadRequestError("One of the selected cities no longer exists.");
      }
      const saved = alreadySaved.has(keyOf(p.city_id, p.area_id));
      if (!city.is_active && !saved) {
        throw new BadRequestError("One of the selected cities is inactive.");
      }
      if (p.area_id) {
        const area = areaById.get(p.area_id);
        if (!area) {
          throw new BadRequestError("One of the selected areas no longer exists.");
        }
        if (area.city_id !== p.city_id) {
          throw new BadRequestError(
            "Selected area does not belong to the selected city."
          );
        }
        if (!area.is_active && !saved) {
          throw new BadRequestError("One of the selected areas is inactive.");
        }
      }
    }

    // whole city wins over its own areas; drop duplicates
    const wholeCities = new Set(
      picks.filter((p) => !p.area_id).map((p) => p.city_id)
    );
    const seen = new Set();
    const result = [];
    for (const p of picks) {
      if (p.area_id && wholeCities.has(p.city_id)) continue;
      const key = keyOf(p.city_id, p.area_id);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(p);
    }
    return result;
  },

  replaceForVerifier: async (verifierId, rows, trx) => {
    await conn(trx)("field_verifier_locations")
      .where({ field_verifier_id: verifierId })
      .del();
    if (rows.length) {
      await conn(trx)("field_verifier_locations").insert(
        rows.map((r) => ({
          field_verifier_id: verifierId,
          city_id: r.city_id,
          area_id: r.area_id,
        }))
      );
    }
  },

  // Decide field_verifiers.city_id (used by the mobile app):
  // keep the current city if still covered, else first covered city A to Z, else null.
  computeCityId: async (verifierId, currentCityId, trx) => {
    const rows = await conn(trx)("field_verifier_locations as l")
      .join("cities", "l.city_id", "cities.id")
      .where("l.field_verifier_id", verifierId)
      .select("l.city_id", "cities.name")
      .orderByRaw("LOWER(cities.name) asc, l.city_id asc");
    if (!rows.length) return null;
    if (currentCityId && rows.some((r) => r.city_id === Number(currentCityId))) {
      return Number(currentCityId);
    }
    return rows[0].city_id;
  },

  // After an area is deleted: drop its rows and fix city_id of affected verifiers.
  removeArea: async (areaId, trx) => {
    const affected = await conn(trx)("field_verifier_locations")
      .where({ area_id: areaId })
      .distinct("field_verifier_id");
    await conn(trx)("field_verifier_locations").where({ area_id: areaId }).del();
    await verifierLocations.fixCityIds(
      affected.map((a) => a.field_verifier_id),
      trx
    );
  },

  // After a city is deleted: drop the city row and all its area rows, then fix city_id.
  removeCity: async (cityId, trx) => {
    const affected = await conn(trx)("field_verifier_locations")
      .where({ city_id: cityId })
      .distinct("field_verifier_id");
    await conn(trx)("field_verifier_locations").where({ city_id: cityId }).del();
    await verifierLocations.fixCityIds(
      affected.map((a) => a.field_verifier_id),
      trx
    );
  },

  fixCityIds: async (verifierIds, trx) => {
    for (const id of verifierIds) {
      const v = await conn(trx)("field_verifiers").where({ id }).first("city_id");
      if (!v) continue;
      const cityId = await verifierLocations.computeCityId(id, v.city_id, trx);
      if (cityId !== v.city_id) {
        await conn(trx)("field_verifiers")
          .where({ id })
          .update({ city_id: cityId });
      }
    }
  },

  // Paged, searchable list for the picker: whole cities and areas, grouped by state, then city, A to Z.
  // The state is only shown. Search matches city and area names.
  searchOptions: async ({ search, page, limit }) => {
    const offset = (page - 1) * limit;
    const term = String(search || "").trim();
    const like = `%${term}%`;
    const hasSearch = term.length > 0;

    const cities = db("cities")
      .leftJoin("states", "cities.state_id", "states.id")
      .whereNull("cities.deleted_at")
      .where("cities.is_active", true)
      .modify((q) => hasSearch && q.where("cities.name", "ilike", like))
      .select(
        "cities.id as city_id",
        db.raw("NULL::integer as area_id"),
        "states.name as state_name",
        "cities.name as city_name",
        db.raw("NULL::text as area_name"),
        db.raw("0 as kind")
      );

    const areas = db("areas")
      .join("cities", "areas.city_id", "cities.id")
      .leftJoin("states", "cities.state_id", "states.id")
      .whereNull("areas.deleted_at")
      .where("areas.is_active", true)
      .whereNull("cities.deleted_at")
      .where("cities.is_active", true)
      .modify(
        (q) =>
          hasSearch &&
          q.where(function () {
            this.where("areas.name", "ilike", like).orWhere(
              "cities.name",
              "ilike",
              like
            );
          })
      )
      .select(
        "cities.id as city_id",
        "areas.id as area_id",
        "states.name as state_name",
        "cities.name as city_name",
        "areas.name as area_name",
        db.raw("1 as kind")
      );

    const rows = await db
      .select("*")
      .from(cities.unionAll([areas]).as("opts"))
      .orderByRaw(
        "LOWER(state_name) asc nulls last, LOWER(city_name) asc, city_id asc, kind asc, LOWER(area_name) asc nulls first, area_id asc"
      )
      .limit(limit + 1)
      .offset(offset);

    const hasMore = rows.length > limit;
    return {
      items: rows.slice(0, limit).map((r) => ({
        city_id: r.city_id,
        area_id: r.area_id,
        state_name: r.state_name,
        label: r.area_id ? `${r.city_name}, ${r.area_name}` : r.city_name,
      })),
      has_more: hasMore,
    };
  },
};

module.exports = verifierLocations;
