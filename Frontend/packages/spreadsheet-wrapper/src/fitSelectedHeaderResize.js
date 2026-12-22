/**
 * Google Sheets behavior for double-clicking a row/column header border:
 * if the row (or column) is part of the current selection, fit ALL selected
 * rows (or columns), not only the one under the cursor.
 *
 * Univer's own double-click handler fits just the hovered row, and for columns
 * ignores a select-all selection. The fit commands already accept several
 * ranges, so this widens the ranges of that one double-click call and changes
 * nothing else.
 *
 * Skipped for remote/local-only executions (fromCollab / onlyLocal) so a
 * collaborator's command is never widened by this user's own selection.
 */
const ROW_FIT_COMMAND_ID = "sheet.command.set-row-is-auto-height";
const COL_FIT_COMMAND_ID = "sheet.command.set-col-auto-width";

function isInt(value) {
  return Number.isInteger(value);
}

function readSelectionRanges(univerAPI) {
  const sheet = univerAPI.getActiveWorkbook?.()?.getActiveSheet?.();
  const rangeList = sheet?.getSelection?.()?.getActiveRangeList?.() || [];
  const worksheet = sheet?.getSheet?.();
  const rowCount = worksheet?.getRowCount?.();
  const columnCount = worksheet?.getColumnCount?.();
  const ranges = rangeList
    .map((range) => range?.getRange?.())
    .filter(
      (range) =>
        range &&
        isInt(range.startRow) &&
        isInt(range.endRow) &&
        isInt(range.startColumn) &&
        isInt(range.endColumn)
    );
  return { ranges, rowCount, columnCount };
}

function widenRowFit(univerAPI, params) {
  const original = params?.ranges;
  // Only the double-click shape: exactly one single-row range.
  if (
    !Array.isArray(original) ||
    original.length !== 1 ||
    original[0].startRow !== original[0].endRow
  ) {
    return;
  }
  const row = original[0].startRow;
  const { ranges, columnCount } = readSelectionRanges(univerAPI);
  if (!isInt(columnCount)) return;

  // Selected full-width ranges (whole rows or select-all) that contain the row.
  const fullRowRanges = ranges.filter(
    (range) => range.startColumn <= 0 && range.endColumn >= columnCount - 1
  );
  const containing = fullRowRanges.some(
    (range) => range.startRow <= row && row <= range.endRow
  );
  if (!containing) return;

  params.ranges = fullRowRanges.map((range) => ({
    startRow: range.startRow,
    endRow: range.endRow,
    startColumn: original[0].startColumn,
    endColumn: original[0].endColumn,
  }));
}

function widenColumnFit(univerAPI, params) {
  const original = params?.ranges;
  if (
    !Array.isArray(original) ||
    original.length !== 1 ||
    original[0].startColumn !== original[0].endColumn
  ) {
    return;
  }
  const column = original[0].startColumn;
  const { ranges, rowCount } = readSelectionRanges(univerAPI);
  if (!isInt(rowCount)) return;

  const fullColumnRanges = ranges.filter(
    (range) => range.startRow <= 0 && range.endRow >= rowCount - 1
  );
  const containing = fullColumnRanges.some(
    (range) => range.startColumn <= column && column <= range.endColumn
  );
  if (!containing) return;

  params.ranges = fullColumnRanges.map((range) => ({
    startColumn: range.startColumn,
    endColumn: range.endColumn,
    startRow: original[0].startRow,
    endRow: original[0].endRow,
  }));
}

/**
 * @returns {() => void} dispose
 */
export function installFitSelectedHeaderResize(univerAPI) {
  const commandService = univerAPI?._commandService;
  if (!commandService?.beforeCommandExecuted) {
    return () => {};
  }

  const disposable = commandService.beforeCommandExecuted((info, options) => {
    try {
      if (options?.fromCollab || options?.onlyLocal) return;
      if (info?.id === ROW_FIT_COMMAND_ID) {
        widenRowFit(univerAPI, info.params);
      } else if (info?.id === COL_FIT_COMMAND_ID) {
        widenColumnFit(univerAPI, info.params);
      }
    } catch {
      // Never block a resize: on any problem Univer's default behavior runs.
    }
  });

  return () => disposable?.dispose?.();
}
