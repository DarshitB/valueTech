/**
 * Indexes for Verifier Overview lookups by verifier and by order.
 * Indexes only. No data change.
 *
 * @param { import("knex").Knex } knex
 */
exports.up = async function (knex) {
  await knex.schema.raw(`
    CREATE INDEX IF NOT EXISTS idx_orders_field_verifier_id
    ON orders (field_verifier_id)
  `);
  await knex.schema.raw(`
    CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id
    ON order_status_history (order_id)
  `);
  await knex.schema.raw(`
    CREATE INDEX IF NOT EXISTS idx_order_media_image_video_order_id
    ON order_media_image_video (order_id)
  `);
};

/**
 * @param { import("knex").Knex } knex
 */
exports.down = async function (knex) {
  await knex.schema.raw(`DROP INDEX IF EXISTS idx_order_media_image_video_order_id`);
  await knex.schema.raw(`DROP INDEX IF EXISTS idx_order_status_history_order_id`);
  await knex.schema.raw(`DROP INDEX IF EXISTS idx_orders_field_verifier_id`);
};
