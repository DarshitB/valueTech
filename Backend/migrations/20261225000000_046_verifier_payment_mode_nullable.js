/**
 * Payment mode can stay empty on a Pending save.
 * Schema only. Existing rows keep their mode.
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.schema.alterTable("order_verifier_payments", (table) => {
    table.string("mode", 20).nullable().alter();
  });
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  const blank = await knex("order_verifier_payments").whereNull("mode").first();
  if (blank) return;
  await knex.schema.alterTable("order_verifier_payments", (table) => {
    table.string("mode", 20).notNullable().alter();
  });
};
