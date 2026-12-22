/**
 * Third location level: State > City > Area.
 * Schema only. Permission rows are added manually (see Backend/steps_to_follow.md).
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  await knex.schema.createTable("areas", (table) => {
    table.increments("id").primary();
    // text: an area name can be a long address
    table.text("name").notNullable();
    table
      .integer("city_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("cities")
      .onDelete("CASCADE");
    table.boolean("is_active").defaultTo(true);

    table.timestamp("created_at").defaultTo(knex.fn.now());
    table
      .integer("created_by")
      .unsigned()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");
    table.timestamp("updated_at").nullable();
    table
      .integer("updated_by")
      .unsigned()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");
    table.timestamp("deleted_at").nullable();
    table
      .integer("deleted_by")
      .unsigned()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");

    table.index("city_id", "areas_city_id_index");
  });

  // One name per city (ignoring case), only among non-deleted rows.
  // md5() keeps the index small so very long names (full addresses) still work.
  await knex.raw(`
    CREATE UNIQUE INDEX areas_city_name_unique
    ON areas (city_id, md5(LOWER(name)))
    WHERE deleted_at IS NULL
  `);
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists("areas");
};
