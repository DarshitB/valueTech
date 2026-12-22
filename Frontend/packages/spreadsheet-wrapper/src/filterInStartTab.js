import { IMenuManagerService } from "@univerjs/ui";

/**
 * Move the Filter button (with its Clear / Re-calc dropdown) from the Data tab
 * to the Start tab, like Google Sheets' toolbar.
 *
 * It reuses Univer's own filter menu node (same command, same behavior). The
 * Data tab entry is removed only AFTER the Start tab entry was added, so if
 * anything is missing or fails, the button simply stays on the Data tab.
 *
 * @returns {() => void} dispose (cancels the pending retry)
 */
const FILTER_COMMAND_ID = "sheet.command.smart-toggle-filter";
const START_OTHERS_GROUP = "ribbon.start.others";
const DATA_ORGANIZATION_GROUP = "ribbon.data.organization";
const START_TAB_ORDER = 50;
const RETRY_MS = 150;
const MAX_TRIES = 40;

function findMenuNode(tree, key) {
  if (!tree || typeof tree !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(tree, key)) return tree[key];
  for (const value of Object.values(tree)) {
    const found = findMenuNode(value, key);
    if (found) return found;
  }
  return null;
}

export function installFilterInStartTab(univerAPI) {
  let timer = 0;
  let tries = 0;
  let done = false;

  const attempt = () => {
    timer = 0;
    if (done) return;
    tries += 1;
    try {
      const menuManager = univerAPI?._injector?.get?.(IMenuManagerService);
      const node = findMenuNode(menuManager?._menu, FILTER_COMMAND_ID);
      if (node?.menuItemFactory) {
        const startGroup = findMenuNode(menuManager._menu, START_OTHERS_GROUP);
        // Already moved once (e.g. re-init): do nothing.
        if (startGroup && FILTER_COMMAND_ID in startGroup) {
          done = true;
          return;
        }
        menuManager.mergeMenu({
          [START_OTHERS_GROUP]: {
            [FILTER_COMMAND_ID]: { ...node, order: START_TAB_ORDER },
          },
        });
        // Only remove it from the Data tab once the Start tab has it.
        const addedToStart = findMenuNode(menuManager._menu, START_OTHERS_GROUP);
        if (addedToStart && FILTER_COMMAND_ID in addedToStart) {
          const dataGroup = findMenuNode(
            menuManager._menu,
            DATA_ORGANIZATION_GROUP
          );
          if (dataGroup && FILTER_COMMAND_ID in dataGroup) {
            delete dataGroup[FILTER_COMMAND_ID];
          }
          menuManager.menuChanged$?.next?.();
        }
        done = true;
        return;
      }
    } catch {
      // Menu placement is cosmetic: never affect the editor.
    }
    if (tries < MAX_TRIES) {
      timer = setTimeout(attempt, RETRY_MS);
    }
  };

  timer = setTimeout(attempt, 0);

  return () => {
    done = true;
    if (timer) clearTimeout(timer);
  };
}
