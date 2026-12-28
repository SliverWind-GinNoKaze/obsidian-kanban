import update from 'immutability-helper';
import { memo, useCallback, useContext, useEffect, useRef, useState } from 'preact/compat';
import { StateManager } from 'src/StateManager';
import { Path } from 'src/dnd/types';
import { getCheckboxCycleStatus, showCheckboxStyleMenu } from 'src/helpers/checkboxStyleMenu';
import { getNextTaskState, getTaskState } from 'src/helpers/taskStates';
import { t } from 'src/lang/helpers';
import { getTaskStatusDone, toggleTask } from 'src/parsers/helpers/inlineMetadata';

import { BoardModifiers } from '../../helpers/boardModifiers';
import { Icon } from '../Icon/Icon';
import { KanbanContext } from '../context';
import { c } from '../helpers';
import { Item } from '../types';
import { CheckboxPanel } from './CheckboxPanel';

interface ItemCheckboxProps {
  path: Path;
  item: Item;
  shouldMarkItemsComplete: boolean;
  stateManager: StateManager;
  boardModifiers: BoardModifiers;
}

export const ItemCheckbox = memo(function ItemCheckbox({
  shouldMarkItemsComplete,
  path,
  item,
  stateManager,
  boardModifiers,
}: ItemCheckboxProps) {
  const { view } = useContext(KanbanContext);
  const controller = stateManager.useSetting('checkbox-controller');
  const inputRef = useRef<HTMLInputElement>(null);
  const longPressRef = useRef<number>();
  const suppressClickRef = useRef(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const closePanel = useCallback(() => setPanelOpen(false), []);
  const builtin = controller !== 'external';
  useEffect(() => {
    setPanelOpen(false);
  }, [controller]);
  useEffect(() => {
    const win = inputRef.current?.win ?? activeWindow;
    return () => win.clearTimeout(longPressRef.current);
  }, []);
  const shouldShowCheckbox = stateManager.useSetting('show-checkboxes');

  const [isCtrlHoveringCheckbox, setIsCtrlHoveringCheckbox] = useState(false);
  const [isHoveringCheckbox, setIsHoveringCheckbox] = useState(false);

  const setCheckChar = useCallback(
    (symbol: string) => {
      boardModifiers.updateItem(
        path,
        update(item, { data: { checkChar: { $set: symbol }, checked: { $set: symbol !== ' ' } } })
      );
    },
    [item, boardModifiers, ...path]
  );

  const onCheckboxChange = useCallback(() => {
    if (builtin) {
      setCheckChar(getNextTaskState(item.data.checkChar));
      return;
    }
    const cycleStatus = getCheckboxCycleStatus(stateManager.app, item.data.checkChar);
    if (cycleStatus !== undefined) {
      setCheckChar(cycleStatus);
      return;
    }
    const updates = toggleTask(item, stateManager.file, stateManager.app);
    if (updates) {
      const [itemStrings, checkChars, thisIndex] = updates;
      const replacements: Item[] = itemStrings.map((str, i) => {
        const next = stateManager.getNewItem(str, checkChars[i]);
        if (i === thisIndex) {
          next.id = item.id;
          next.data.skipProgress = item.data.skipProgress;
        }
        return next;
      });

      boardModifiers.replaceItem(path, replacements);
    } else {
      boardModifiers.updateItem(
        path,
        update(item, {
          data: {
            checkChar: {
              $apply: (v) => {
                return v === ' ' ? getTaskStatusDone(stateManager.app) : ' ';
              },
            },
            $toggle: ['checked'],
          },
        })
      );
    }
  }, [builtin, item, stateManager, boardModifiers, setCheckChar, ...path]);

  useEffect(() => {
    if (isHoveringCheckbox) {
      const handler = (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey) {
          setIsCtrlHoveringCheckbox(true);
        } else {
          setIsCtrlHoveringCheckbox(false);
        }
      };

      activeWindow.addEventListener('keydown', handler);
      activeWindow.addEventListener('keyup', handler);

      return () => {
        activeWindow.removeEventListener('keydown', handler);
        activeWindow.removeEventListener('keyup', handler);
      };
    }
  }, [isHoveringCheckbox]);

  if (!(shouldMarkItemsComplete || shouldShowCheckbox)) {
    return null;
  }

  return (
    <div
      onContextMenuCapture={(event) => {
        if (event.target !== inputRef.current) return;
        if (builtin) {
          event.preventDefault();
          event.stopPropagation();
          setPanelOpen(true);
        } else {
          showCheckboxStyleMenu(stateManager.app, event, item.data.checkChar, setCheckChar, view);
        }
      }}
      onMouseEnter={(e) => {
        setIsHoveringCheckbox(true);

        if (e.ctrlKey || e.metaKey) {
          setIsCtrlHoveringCheckbox(true);
        }
      }}
      onMouseLeave={() => {
        setIsHoveringCheckbox(false);

        if (isCtrlHoveringCheckbox) {
          setIsCtrlHoveringCheckbox(false);
        }
      }}
      className={c('item-prefix-button-wrapper')}
    >
      {shouldShowCheckbox && !isCtrlHoveringCheckbox && (
        <span className={c('checkbox-control')}>
          <input
            ref={inputRef}
            aria-label={builtin ? t(getTaskState(item.data.checkChar).label) : t('Card status')}
            onChange={(event) => {
              event.stopPropagation();
              onCheckboxChange();
            }}
            onClick={(event) => {
              if (builtin) event.stopPropagation();
              if (suppressClickRef.current) {
                event.preventDefault();
                suppressClickRef.current = false;
              }
            }}
            onKeyDown={(event) => {
              if (
                builtin &&
                (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
              ) {
                event.preventDefault();
                event.stopPropagation();
                setPanelOpen(true);
              }
            }}
            onPointerDown={(event) => {
              if (!builtin || event.button !== 0) return;
              event.stopPropagation();
              suppressClickRef.current = false;
              longPressRef.current = inputRef.current.win.setTimeout(() => {
                suppressClickRef.current = true;
                setPanelOpen(true);
              }, 450);
            }}
            onPointerUp={() => inputRef.current?.win.clearTimeout(longPressRef.current)}
            onPointerCancel={() => inputRef.current?.win.clearTimeout(longPressRef.current)}
            onPointerLeave={() => inputRef.current?.win.clearTimeout(longPressRef.current)}
            type="checkbox"
            className={builtin ? c('checkbox-input') : 'task-list-item-checkbox'}
            checked={item.data.checked}
            data-task={builtin ? undefined : item.data.checkChar}
          />
          {builtin && (
            <span
              aria-hidden="true"
              className={c(`checkbox-state-${getTaskState(item.data.checkChar).group}`)}
            >
              <Icon name={`lucide-${getTaskState(item.data.checkChar).icon}`} />
            </span>
          )}
          {builtin && panelOpen && inputRef.current && (
            <CheckboxPanel
              anchor={inputRef.current}
              current={item.data.checkChar}
              onSelect={setCheckChar}
              onClose={closePanel}
            />
          )}
        </span>
      )}
      {(isCtrlHoveringCheckbox || (!shouldShowCheckbox && shouldMarkItemsComplete)) && (
        <a
          onClick={() => {
            boardModifiers.archiveItem(path);
          }}
          className={`${c('item-prefix-button')} clickable-icon`}
          aria-label={isCtrlHoveringCheckbox ? undefined : 'Archive card'}
        >
          <Icon name="sheets-in-box" />
        </a>
      )}
    </div>
  );
});
