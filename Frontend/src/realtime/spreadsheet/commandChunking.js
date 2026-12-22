/**
 * Split an oversized "set-range-values" mutation (typically a big paste) into
 * several smaller ones so each stays under the server's per-command size limit
 * (PAYLOAD_LIMITS.command = 256 KB in Backend/src/socket/spreadsheetProtocol.js).
 *
 * Safe by design: anything that is not a plain, oversized row/column matrix is
 * returned unchanged, so small edits and other commands behave exactly as before.
 */
const SET_RANGE_VALUES_MUTATION_ID = "sheet.mutation.set-range-values";

// Server limit is 256 KB for the whole payload. Only split above this size…
export const CHUNK_TRIGGER_BYTES = 180 * 1024;
// …and aim each piece well below the limit (leaves room for the envelope).
export const CHUNK_TARGET_BYTES = 120 * 1024;

const encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

function byteLength(value) {
  const json = JSON.stringify(value);
  if (json == null) return 0;
  return encoder ? encoder.encode(json).length : json.length;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {string} commandId
 * @param {object|null} params
 * @returns {Array<object|null>} one entry when no split is needed
 */
export function splitOversizedSetRangeValuesParams(
  commandId,
  params,
  { triggerBytes = CHUNK_TRIGGER_BYTES, targetBytes = CHUNK_TARGET_BYTES } = {}
) {
  if (commandId !== SET_RANGE_VALUES_MUTATION_ID || !isPlainObject(params)) {
    return [params];
  }

  const { cellValue } = params;
  // Only the plain { row: { col: cell } } form; the wrapped { data } form stays as is.
  if (!isPlainObject(cellValue) || isPlainObject(cellValue.data)) {
    return [params];
  }

  if (byteLength(params) <= triggerBytes) {
    return [params];
  }

  const rows = Object.entries(cellValue);
  if (rows.length < 2) {
    return [params];
  }

  const chunks = [];
  let current = {};
  let currentBytes = 0;
  let currentCount = 0;

  rows.forEach(([rowKey, columns]) => {
    const rowBytes = byteLength(columns) + rowKey.length + 6;
    if (currentCount > 0 && currentBytes + rowBytes > targetBytes) {
      chunks.push(current);
      current = {};
      currentBytes = 0;
      currentCount = 0;
    }
    current[rowKey] = columns;
    currentBytes += rowBytes;
    currentCount += 1;
  });
  if (currentCount > 0) {
    chunks.push(current);
  }

  if (chunks.length < 2) {
    return [params];
  }

  return chunks.map((matrix) => ({ ...params, cellValue: matrix }));
}
