/**
 * #2 Verifier locations, KM rate. Schema only.
 * Existing verifier cities are copied by a manual SQL step (Backend/steps_to_follow.md).
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.schema.createTable("field_verifier_locations", (table) => {
    table.increments("id").primary();
    table
      .integer("field_verifier_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("field_verifiers")
      .onDelete("CASCADE");
    table
      .integer("city_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("cities")
      .onDelete("CASCADE");
    // null = the whole city, otherwise that area of the city
    table
      .integer("area_id")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("areas")
      .onDelete("CASCADE");
    table.timestamp("created_at").defaultTo(knex.fn.now());

    table.index("field_verifier_id", "fvl_verifier_index");
    table.index("city_id", "fvl_city_index");
    table.index("area_id", "fvl_area_index");
  });

  await knex.raw(`
    CREATE UNIQUE INDEX fvl_whole_city_unique
    ON field_verifier_locations (field_verifier_id, city_id)
    WHERE area_id IS NULL
  `);
  await knex.raw(`
    CREATE UNIQUE INDEX fvl_area_unique
    ON field_verifier_locations (field_verifier_id, area_id)
    WHERE area_id IS NOT NULL
  `);

  await knex.schema.alterTable("field_verifiers", (table) => {
    table.decimal("km_rate", 7, 2).nullable();
  });
  // nullable: a delete can leave a verifier with no locations
  await knex.raw(
    "ALTER TABLE field_verifiers ALTER COLUMN city_id DROP NOT NULL"
  );
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  const row = await knex("field_verifiers").whereNull("city_id").count("* as c").first();
  if (Number(row.c) > 0) {
    throw new Error(
      "Cannot roll back: some verifiers have no city. Give them a city first."
    );
  }
  await knex.schema.alterTable("field_verifiers", (table) => {
    table.dropColumn("km_rate");
  });
  await knex.raw(
    "ALTER TABLE field_verifiers ALTER COLUMN city_id SET NOT NULL"
  );
  await knex.schema.dropTableIfExists("field_verifier_locations");
};
