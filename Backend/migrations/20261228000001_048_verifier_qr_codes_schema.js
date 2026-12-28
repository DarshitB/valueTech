/**
 * Payment QR images of a field verifier. One verifier can have many.
 * Files are kept in Backend/private_uploads/verifier-qr, not in the public uploads folder.
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.schema.createTable("field_verifier_qr_codes", (table) => {
    table.increments("id").primary();
    table
      .integer("field_verifier_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("field_verifiers")
      .onDelete("CASCADE");
    table.string("file_name", 100).notNullable();
    table.string("mime_type", 50).notNullable();
    table
      .integer("created_by")
      .unsigned()
      .nullable()
      .references("id")
      .inTable("users")
      .onDelete("SET NULL");
    table.timestamp("created_at").defaultTo(knex.fn.now());

    table.index("field_verifier_id", "fvqr_verifier_index");
  });
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists("field_verifier_qr_codes");
};
