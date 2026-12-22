import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, useParams } from "react-router-dom";
import { overlayInProgressEdit } from "@spreadsheet-wrapper";
import {
  clearSelectedSpreadsheet,
  fetchSpreadsheetById,
  saveSpreadsheetById,
} from "../../redux/reducers/spreadsheetReducer";
import { usePageTitle } from "../../context/PageTitleContext";
import { useSpreadsheetActiveCellPublisher } from "../../hooks/useSpreadsheetActiveCellPublisher";
import {
  SpreadsheetRealtimeProvider,
  useSpreadsheetRealtime,
} from "../../realtime/spreadsheet";
import { SpreadsheetSessionColorProvider } from "./SpreadsheetSessionColorContext";
import SpreadsheetPresencePanel from "./SpreadsheetPresencePanel";
import SpreadsheetRealtimeSurface from "./SpreadsheetRealtimeSurface";
import { useSpreadsheetKeyboardShortcuts } from "./spreadsheetKeyboardShortcuts";
import { useSpreadsheetUnsavedNavigationGuard } from "../../hooks/useSpreadsheetUnsavedNavigationGuard";
import { toast } from "react-toastify";
import NotFound from "../NotFound";
import { recordSpreadsheetCollaborationEvent } from "../../realtime/spreadsheet/collaborationTelemetry";
import { getSpreadsheetCollaborationConfig } from "../../realtime/spreadsheet/collaborationConfig";
import {
  buildCheckpointSavePayload,
  isStaleCheckpointError,
  readCheckpointRevision,
  readStaleCheckpointRevision,
} from "../../realtime/spreadsheet/checkpointSave";

const AUTOSAVE_DELAY_MS = 3000;
const SAVED_STATUS_DISPLAY_MS = 2000;

const SAVE_STATUS_LABELS = {
  idle: "",
  saving: "Saving...",
  saved: "Saved",
  failed: "Save Failed",
};

function SpreadsheetRealtimeEditorContent({
  spreadsheetRef,
  workbookName,
  workbookData,
  onWorkbookChange,
  onError,
  saveStatus,
  editorSaving,
  isDirty,
  onManualSave,
  restoreInProgressEdit = null,
  onAuthoritativeRevision = null,
  onSessionReplacedChange = null,
  onTakeOver = null,
}) {
  const takeOverOverlayRef = useRef(null);
  const { localCell, localWorksheetId, publishActiveCell } =
    useSpreadsheetActiveCellPublisher();
  const { lastAuthoritativeRevision, collaborationProtocol, sessionReplaced } =
    useSpreadsheetRealtime();

  // Tell the parent (owner of the save queue) so a cut-off tab never saves.
  useEffect(() => {
    onSessionReplacedChange?.(sessionReplaced);
  }, [sessionReplaced, onSessionReplacedChange]);

  // While paused, swallow keyboard/paste input that is not inside the overlay
  // so nothing can be typed into the stale grid behind it.
  useEffect(() => {
    if (!sessionReplaced) return undefined;

    document.activeElement?.blur?.();
    const block = (event) => {
      if (takeOverOverlayRef.current?.contains(event.target)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    const types = ["keydown", "keypress", "keyup", "paste", "cut", "beforeinput"];
    types.forEach((type) => window.addEventListener(type, block, true));
    return () => {
      types.forEach((type) => window.removeEventListener(type, block, true));
    };
  }, [sessionReplaced]);
  const notifyUnsafeUndoBlocked = useCallback(() => {
    toast.info(
      "Nothing left to undo here. A collaborator changed the sheet.",
      { toastId: "spreadsheet-safe-undo-blocked" }
    );
  }, []);
  useSpreadsheetKeyboardShortcuts({
    spreadsheetRef,
    onManualSave,
    onUnsafeUndoBlocked: notifyUnsafeUndoBlocked,
  });

  useEffect(() => {
    if (
      collaborationProtocol === "v2" &&
      Number.isSafeInteger(lastAuthoritativeRevision) &&
      lastAuthoritativeRevision >= 0
    ) {
      onAuthoritativeRevision?.(lastAuthoritativeRevision);
    }
  }, [
    collaborationProtocol,
    lastAuthoritativeRevision,
    onAuthoritativeRevision,
  ]);

  return (
    <div className="height-full-occupied spreadsheet-editor-container">
      <div
        className="add-action-buttons"
        style={{
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "10px",
          gap: "12px",
        }}
      >
        <SpreadsheetPresencePanel localActiveCell={localCell} />
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          {SAVE_STATUS_LABELS[saveStatus] && (
            <span
              className={saveStatus === "failed" ? "text-danger" : "text-muted"}
              style={{ fontSize: "13px" }}
            >
              {SAVE_STATUS_LABELS[saveStatus]}
            </span>
          )}
          <button
            className="btn"
            type="button"
            onClick={onManualSave}
            disabled={editorSaving || !isDirty || sessionReplaced}
          >
            {editorSaving ? (
              <>
                <span
                  className="spinner-border spinner-border-sm me-1"
                  role="status"
                  aria-hidden="true"
                />
                Saving...
              </>
            ) : (
              "Save"
            )}
          </button>
        </div>
      </div>

      <SpreadsheetRealtimeSurface
        spreadsheetRef={spreadsheetRef}
        workbookName={workbookName}
        workbookData={workbookData}
        onWorkbookChange={onWorkbookChange}
        onError={onError}
        localCell={localCell}
        localWorksheetId={localWorksheetId}
        publishActiveCell={publishActiveCell}
        restoreInProgressEdit={restoreInProgressEdit}
      />

      {sessionReplaced && (
        <div
          ref={takeOverOverlayRef}
          role="alertdialog"
          aria-live="assertive"
          style={{
            position: "absolute",
            inset: 0,
            // Above the grid's collaborator name badges and popups.
            zIndex: 100000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(255, 255, 255, 0.85)",
          }}
        >
          <div style={{ textAlign: "center", maxWidth: "420px", padding: "24px" }}>
            <h5 style={{ marginBottom: "8px" }}>Opened in another tab</h5>
            <p style={{ marginBottom: "16px" }}>
              This spreadsheet is open in another tab or device with your
              account, so this tab is paused. Click below to continue here.
            </p>
            <button className="btn" type="button" onClick={onTakeOver}>
              Click to take over
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SpreadsheetEditor() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { setTitle } = usePageTitle();
  const spreadsheetRef = useRef(null);

  const { selected, detailLoading, detailError, editorSaving } = useSelector(
    (state) => state.spreadsheets
  );

  // Realtime session id — connect only after spreadsheet loads successfully
  const realtimeSpreadsheetId =
    selected?.id && !detailError ? id : null;

  const dirtyRef = useRef(false);
  const changeGenerationRef = useRef(0);
  const autosaveTimerRef = useRef(null);
  const savedStatusTimerRef = useRef(null);
  const savingInProgressRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const saveProcessorRunningRef = useRef(false);
  const currentRevisionRef = useRef(0);
  // Set while this tab was replaced by a newer tab of the same user. A cut-off
  // tab has stale local data: it must never save (would overwrite newer work).
  const sessionReplacedRef = useRef(false);
  const resyncHistoryRef = useRef([]);
  const checkpointsEnabled =
    getSpreadsheetCollaborationConfig().checkpointsEnabled;
  const [saveStatus, setSaveStatus] = useState("idle");
  const [isDirty, setIsDirty] = useState(false);
  const [isSavingInProgress, setIsSavingInProgress] = useState(false);

  const setSavingInProgress = useCallback((inProgress) => {
    savingInProgressRef.current = inProgress;
    setIsSavingInProgress(inProgress);
  }, []);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setIsDirty(true);
  }, []);

  const markClean = useCallback(() => {
    dirtyRef.current = false;
    setIsDirty(false);
  }, []);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const clearSavedStatusTimer = useCallback(() => {
    if (savedStatusTimerRef.current) {
      clearTimeout(savedStatusTimerRef.current);
      savedStatusTimerRef.current = null;
    }
  }, []);

  const showSavingStatus = useCallback(() => {
    clearSavedStatusTimer();
    setSaveStatus("saving");
  }, [clearSavedStatusTimer]);

  const showSavedStatus = useCallback(() => {
    clearSavedStatusTimer();
    setSaveStatus("saved");
    savedStatusTimerRef.current = setTimeout(() => {
      savedStatusTimerRef.current = null;
      setSaveStatus("idle");
    }, SAVED_STATUS_DISPLAY_MS);
  }, [clearSavedStatusTimer]);

  const showFailedStatus = useCallback(() => {
    clearSavedStatusTimer();
    setSaveStatus("failed");
  }, [clearSavedStatusTimer]);

  const collectSavePayload = useCallback(async () => {
    if (!checkpointsEnabled) {
      const workbookData = await spreadsheetRef.current?.getWorkbookData?.();
      return workbookData ? { workbook_data: workbookData } : null;
    }

    const workbookData =
      spreadsheetRef.current?.getWorkbookDataForSync?.() ||
      (await spreadsheetRef.current?.getWorkbookData?.());
    if (!workbookData) {
      return null;
    }

    return buildCheckpointSavePayload({
      workbookData,
      baseRevision: currentRevisionRef.current,
      personalDraft: spreadsheetRef.current?.getInProgressEdit?.() || null,
    });
  }, [checkpointsEnabled]);

  const dispatchSave = useCallback(
    async (payload) => {
      const result = await dispatch(
        saveSpreadsheetById({
          id,
          ...payload,
        })
      );

      if (saveSpreadsheetById.fulfilled.match(result)) {
        const nextRevision = readCheckpointRevision(result.payload?.data);
        if (nextRevision != null) {
          currentRevisionRef.current = nextRevision;
        }
        return { ok: true, result };
      }

      if (
        checkpointsEnabled &&
        isStaleCheckpointError({
          response: {
            status: result.payload?.status,
            data: result.payload,
          },
        })
      ) {
        // Do NOT advance base_revision and retry the same local workbook — that
        // permanently publishes a stale snapshot at the live head revision.
        return { ok: false, stale: true, result };
      }

      return { ok: false, stale: false, result };
    },
    [checkpointsEnabled, dispatch, id]
  );

  const runSaveQueue = useCallback(
    async (initialForce = false) => {
      if (sessionReplacedRef.current) {
        return;
      }
      if (saveProcessorRunningRef.current) {
        pendingSaveRef.current = true;
        return;
      }

      saveProcessorRunningRef.current = true;
      setSavingInProgress(true);

      let force = initialForce;
      // One aligned retry after STALE_CHECKPOINT — never refetch/remount the editor.
      let staleRetried = false;

      try {
        while (
          (force || dirtyRef.current) &&
          !sessionReplacedRef.current
        ) {
          pendingSaveRef.current = false;
          const generationAtSave = changeGenerationRef.current;

          try {
            showSavingStatus();
            recordSpreadsheetCollaborationEvent("snapshot_save_started", {
              spreadsheetId: id,
              generation: generationAtSave,
            });

            const payload = await collectSavePayload();

            if (!payload) {
              showFailedStatus();
              break;
            }

            let saveResult = await dispatchSave(payload);
            if (!saveResult.ok && saveResult.stale) {
              recordSpreadsheetCollaborationEvent("snapshot_save_failed", {
                spreadsheetId: id,
                generation: generationAtSave,
                reason: "stale_checkpoint",
              });
              // Align save base to live head from 409 details. Do NOT
              // fetchSpreadsheetById — that clears `selected`, remounts the
              // editor (Loading…), and flushes in-progress edits.
              const liveRevision = readStaleCheckpointRevision({
                response: { data: saveResult.result?.payload },
              });
              if (liveRevision != null) {
                currentRevisionRef.current = liveRevision;
              }
              if (!staleRetried && dirtyRef.current) {
                staleRetried = true;
                force = false;
                continue;
              }
              showFailedStatus();
              break;
            }

            if (!saveResult.ok) {
              recordSpreadsheetCollaborationEvent("snapshot_save_failed", {
                spreadsheetId: id,
                generation: generationAtSave,
                reason: "request_rejected",
              });
              showFailedStatus();
              break;
            }

            recordSpreadsheetCollaborationEvent("snapshot_save_succeeded", {
              spreadsheetId: id,
              generation: generationAtSave,
            });

            if (changeGenerationRef.current !== generationAtSave) {
              force = false;
              continue;
            }

            if (pendingSaveRef.current && dirtyRef.current) {
              pendingSaveRef.current = false;
              force = false;
              continue;
            }

            markClean();
            showSavedStatus();
            break;
          } catch (error) {
            recordSpreadsheetCollaborationEvent("snapshot_save_failed", {
              spreadsheetId: id,
              generation: generationAtSave,
              reason: error?.message || "unknown",
            });
            showFailedStatus();
            break;
          } finally {
            force = false;
          }
        }
      } finally {
        setSavingInProgress(false);
        saveProcessorRunningRef.current = false;
      }
    },
    [
      collectSavePayload,
      dispatchSave,
      id,
      markClean,
      setSavingInProgress,
      showFailedStatus,
      showSavedStatus,
      showSavingStatus,
    ]
  );

  const saveWorkbook = useCallback(
    ({ force = false } = {}) => {
      if (sessionReplacedRef.current) {
        return;
      }
      if (!force && !dirtyRef.current) {
        return;
      }

      if (saveProcessorRunningRef.current) {
        pendingSaveRef.current = true;
        return;
      }

      void runSaveQueue(force);
    },
    [runSaveQueue]
  );

  const scheduleAutosave = useCallback(() => {
    clearAutosaveTimer();
    autosaveTimerRef.current = setTimeout(() => {
      saveWorkbook();
    }, AUTOSAVE_DELAY_MS);
  }, [clearAutosaveTimer, saveWorkbook]);

  const handleWorkbookChange = useCallback(() => {
    markDirty();
    changeGenerationRef.current += 1;
    setSaveStatus((currentStatus) =>
      currentStatus === "saved" ? "idle" : currentStatus
    );

    if (savingInProgressRef.current) {
      pendingSaveRef.current = true;
      return;
    }

    scheduleAutosave();
  }, [markDirty, scheduleAutosave]);

  const handleManualSave = useCallback(() => {
    clearAutosaveTimer();
    saveWorkbook({ force: true });
  }, [clearAutosaveTimer, saveWorkbook]);

  const handleSessionReplacedChange = useCallback(
    (replaced) => {
      sessionReplacedRef.current = Boolean(replaced);
      if (replaced) {
        clearAutosaveTimer();
      }
    },
    [clearAutosaveTimer]
  );

  // Reload the latest sheet through the normal open path (same as first load).
  // This remounts the editor, opens a fresh session, and the server then marks
  // the other tab as replaced.
  const handleTakeOver = useCallback(() => {
    clearAutosaveTimer();
    sessionReplacedRef.current = false;
    dispatch(fetchSpreadsheetById(id));
  }, [clearAutosaveTimer, dispatch, id]);

  // Server could not replay the edits this tab missed: reload the latest saved
  // sheet through the normal open path. Capped so a persistent failure cannot
  // loop forever (max 3 reloads within 60s, then ask for a manual refresh).
  const handleResyncRequired = useCallback(() => {
    if (sessionReplacedRef.current) {
      return;
    }
    const now = Date.now();
    resyncHistoryRef.current = resyncHistoryRef.current.filter(
      (time) => now - time < 60_000
    );
    if (resyncHistoryRef.current.length >= 3) {
      toast.error(
        "Could not sync this spreadsheet automatically. Please refresh the page.",
        { toastId: "spreadsheet-resync-failed" }
      );
      return;
    }
    resyncHistoryRef.current.push(now);
    clearAutosaveTimer();
    toast.info("Spreadsheet was out of date. Reloading the latest version.", {
      toastId: "spreadsheet-resync",
    });
    dispatch(fetchSpreadsheetById(id));
  }, [clearAutosaveTimer, dispatch, id]);

  const handleSpreadsheetError = useCallback(() => {
    toast.error("Failed to initialize spreadsheet.");
  }, []);

  useEffect(() => {
    if (String(id).toLowerCase() === "archived") {
      return undefined;
    }

    dispatch(fetchSpreadsheetById(id));

    return () => {
      dispatch(clearSelectedSpreadsheet());
    };
  }, [dispatch, id]);

  useEffect(() => {
    if (selected?.name) {
      setTitle(selected.name);
    }
  }, [selected, setTitle]);

  useEffect(() => {
    if (selected?.id) {
      // Checkpoint base must match the loaded workbook snapshot revision.
      // Live V2 head is advanced separately via onAuthoritativeRevision.
      // Only re-init when opening a sheet — not when revision fields change
      // (that reset base behind live head and caused STALE + remount wipe).
      const snapshotRevision = Number(selected.workbook_revision);
      if (Number.isSafeInteger(snapshotRevision) && snapshotRevision >= 0) {
        currentRevisionRef.current = snapshotRevision;
      } else {
        const headRevision = Number(selected.current_revision);
        currentRevisionRef.current = Number.isSafeInteger(headRevision)
          ? headRevision
          : 0;
      }
      markClean();
      changeGenerationRef.current = 0;
      pendingSaveRef.current = false;
      setSavingInProgress(false);
      saveProcessorRunningRef.current = false;
      clearSavedStatusTimer();
      setSaveStatus("idle");
    }
  }, [selected?.id, clearSavedStatusTimer, markClean, setSavingInProgress]);

  const editorWorkbookData = useMemo(() => {
    const snapshot = selected?.workbook_data;
    if (!snapshot || !checkpointsEnabled || !selected?.personal_draft) {
      return snapshot;
    }

    const clone =
      typeof structuredClone === "function"
        ? structuredClone(snapshot)
        : JSON.parse(JSON.stringify(snapshot));
    return overlayInProgressEdit(clone, selected.personal_draft);
  }, [checkpointsEnabled, selected?.personal_draft, selected?.workbook_data]);

  const shouldGuardNavigation =
    Boolean(selected?.id) && (isDirty || isSavingInProgress);
  useSpreadsheetUnsavedNavigationGuard({
    shouldBlockNavigation: shouldGuardNavigation,
    isSavingInProgress,
  });

  useEffect(() => {
    return () => {
      clearAutosaveTimer();
      clearSavedStatusTimer();
    };
  }, [clearAutosaveTimer, clearSavedStatusTimer]);

  const handleAuthoritativeRevision = useCallback((revision) => {
    if (!Number.isSafeInteger(revision) || revision < 0) {
      return;
    }
    if (revision > currentRevisionRef.current) {
      currentRevisionRef.current = revision;
    }
  }, []);

  const initialRealtimeRevision = useMemo(() => {
    const snapshotRevision = Number(selected?.workbook_revision);
    if (Number.isSafeInteger(snapshotRevision) && snapshotRevision >= 0) {
      return snapshotRevision;
    }
    return null;
  }, [selected?.workbook_revision]);

  if (String(id).toLowerCase() === "archived") {
    return <Navigate to="/spreadsheet/archived" replace />;
  }

  if (detailLoading) {
    return (
      <div
        className="height-full-occupied spreadsheet-editor-container"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div className="loading-indicator" role="status" aria-live="polite">
          <div className="spinner-border" aria-hidden="true" />
          <span>Loading...</span>
        </div>
      </div>
    );
  }

  if (detailError?.status === 404) {
    return <NotFound />;
  }

  if (detailError || !selected) {
    return (
      <div
        className="height-full-occupied spreadsheet-editor-container"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <p>Failed to load spreadsheet.</p>
      </div>
    );
  }

  return (
    <SpreadsheetRealtimeProvider
      spreadsheetId={realtimeSpreadsheetId}
      initialRevision={initialRealtimeRevision}
      onResyncRequired={handleResyncRequired}
    >
      <SpreadsheetSessionColorProvider>
        <SpreadsheetRealtimeEditorContent
          spreadsheetRef={spreadsheetRef}
          workbookName={selected.name}
          workbookData={editorWorkbookData}
          restoreInProgressEdit={
            checkpointsEnabled ? selected.personal_draft : null
          }
          onWorkbookChange={handleWorkbookChange}
          onError={handleSpreadsheetError}
          saveStatus={saveStatus}
          editorSaving={editorSaving}
          isDirty={isDirty}
          onManualSave={handleManualSave}
          onAuthoritativeRevision={handleAuthoritativeRevision}
          onSessionReplacedChange={handleSessionReplacedChange}
          onTakeOver={handleTakeOver}
        />
      </SpreadsheetSessionColorProvider>
    </SpreadsheetRealtimeProvider>
  );
}

export default SpreadsheetEditor;
