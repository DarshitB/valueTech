/**
 * #3 Verifier payment. Schema only. Table starts empty.
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.schema.createTable("order_verifier_payments", (table) => {
    table.increments("id").primary();
    table
      .integer("order_id")
      .unsigned()
      .notNullable()
      .unique()
      .references("id")
      .inTable("orders")
      .onDelete("CASCADE");
    table
      .integer("field_verifier_id")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("field_verifiers")
      .onDelete("SET NULL");
    table.decimal("km", 10, 2).notNullable();
    table.decimal("rate", 10, 2).notNullable();
    table.decimal("extra", 10, 2).notNullable().defaultTo(0);
    table.decimal("total", 12, 2).notNullable();
    table.string("status", 20).notNullable();
    table.string("mode", 20).notNullable();
    table.date("paid_date").nullable();
    table.string("reference_no", 255).nullable();
    table.timestamp("created_at").defaultTo(knex.fn.now());
    table
      .integer("created_by")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");
    table.timestamp("updated_at").nullable();
    table
      .integer("updated_by")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");

    table.index("field_verifier_id", "ovp_verifier_index");
  });
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists("order_verifier_payments");
};
