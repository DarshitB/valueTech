const db = require("../../../db");

const baseSelect = () =>
  db("areas")
    .leftJoin("cities", "areas.city_id", "cities.id")
    .leftJoin("users as created_user", "areas.created_by", "created_user.id")
    .leftJoin("users as updated_user", "areas.updated_by", "updated_user.id")
    .select(
      "areas.id",
      "areas.name",
      "areas.city_id",
      "cities.name as city_name",
      "cities.state_id",
      "areas.is_active",
      "areas.created_at",
      "created_user.name as created_by",
      "areas.updated_at",
      "updated_user.name as updated_by"
    )
    .whereNull("areas.deleted_at")
    .where("areas.is_active", true);

const area = {
  findAllByCity: (cityId) =>
    baseSelect().where("areas.city_id", cityId).orderBy("areas.name", "asc"),

  findById: (id) => baseSelect().where("areas.id", id).first(),

  create: (data) => db("areas").insert(data).returning("*"),

  update: (id, data) => db("areas").where({ id }).update(data).returning("*"),

  softDelete: (id, userId) =>
    db("areas").where({ id }).update({
      deleted_at: new Date(),
      deleted_by: userId,
    }),

  findByNameAndCity: (name, city_id) =>
    db("areas")
      .select("id")
      .whereRaw("LOWER(name) = LOWER(?)", [name])
      .andWhere("city_id", city_id)
      .whereNull("deleted_at")
      .where("is_active", true)
      .first(),

  // Active areas of the given cities, used by the verifier suggestion.
  findActiveByCityIds: (cityIds) =>
    db("areas")
      .join("cities", "areas.city_id", "cities.id")
      .whereIn("areas.city_id", cityIds)
      .whereNull("areas.deleted_at")
      .where("areas.is_active", true)
      .whereNull("cities.deleted_at")
      .where("cities.is_active", true)
      .select(
        "areas.id as area_id",
        "areas.name as area_name",
        "areas.city_id",
        "cities.name as city_name"
      ),

  countActiveByCity: async (city_id) => {
    const row = await db("areas")
      .where({ city_id })
      .whereNull("deleted_at")
      .where("is_active", true)
      .count("id as count")
      .first();
    return Number(row?.count || 0);
  },
};

module.exports = area;
