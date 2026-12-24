import { EditorView } from '@codemirror/view';
import { memo } from 'preact/compat';
import {
  Dispatch,
  StateUpdater,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';
import { StateManager } from 'src/StateManager';
import { useNestedEntityPath } from 'src/dnd/components/Droppable';
import { Path } from 'src/dnd/types';
import { getCheckboxCycleStatus, showCheckboxStyleMenu } from 'src/helpers/checkboxStyleMenu';
import { applyCheckboxIndexes } from 'src/helpers/renderMarkdown';
import { getTaskMarkers, setTaskMarker } from 'src/helpers/taskProgress';
import { getNextTaskState } from 'src/helpers/taskStates';
import { toggleTaskString } from 'src/parsers/helpers/inlineMetadata';

import { MarkdownEditor, allowNewLine } from '../Editor/MarkdownEditor';
import {
  MarkdownClonedPreviewRenderer,
  MarkdownRenderer,
} from '../MarkdownRenderer/MarkdownRenderer';
import { KanbanContext, SearchContext } from '../context';
import { c, useGetDateColorFn, useGetTagColorFn } from '../helpers';
import { EditState, EditingState, Item, isEditing } from '../types';
import { CheckboxPanel } from './CheckboxPanel';
import { DateAndTime, RelativeDate } from './DateAndTime';
import { InlineMetadata } from './InlineMetadata';
import {
  constructDatePicker,
  constructMenuDatePickerOnChange,
  constructMenuTimePickerOnChange,
  constructTimePicker,
} from './helpers';

export function useDatePickers(item: Item, explicitPath?: Path) {
  const { stateManager, boardModifiers } = useContext(KanbanContext);
  const path = explicitPath || useNestedEntityPath();

  return useMemo(() => {
    const onEditDate = (e: MouseEvent) => {
      constructDatePicker(
        e.view,
        stateManager,
        { x: e.clientX, y: e.clientY },
        constructMenuDatePickerOnChange({
          stateManager,
          boardModifiers,
          item,
          hasDate: true,
          path,
        }),
        item.data.metadata.date?.toDate()
      );
    };

    const onEditTime = (e: MouseEvent) => {
      constructTimePicker(
        e.view, // Preact uses real events, so this is safe
        stateManager,
        { x: e.clientX, y: e.clientY },
        constructMenuTimePickerOnChange({
          stateManager,
          boardModifiers,
          item,
          hasTime: true,
          path,
        }),
        item.data.metadata.time
      );
    };

    return {
      onEditDate,
      onEditTime,
    };
  }, [boardModifiers, path, item, stateManager]);
}

export interface ItemContentProps {
  item: Item;
  setEditState: Dispatch<StateUpdater<EditState>>;
  searchQuery?: string;
  showMetadata?: boolean;
  editState: EditState;
  isStatic: boolean;
}

function checkCheckbox(
  stateManager: StateManager,
  title: string,
  checkboxIndex: number,
  symbol?: string
) {
  const task = getTaskMarkers(title)[checkboxIndex];
  if (!task) return title;
  const external = stateManager.getSetting('checkbox-controller') === 'external';
  const next =
    symbol ??
    (external
      ? getCheckboxCycleStatus(stateManager.app, task.symbol)
      : getNextTaskState(task.symbol));
  if (next !== undefined) return setTaskMarker(title, checkboxIndex, next);
  const lineStart = title.lastIndexOf('\n', task.start) + 1;
  const nextLine = title.indexOf('\n', task.end);
  const lineEnd = nextLine < 0 ? title.length : nextLine;
  const update = toggleTaskString(title.slice(lineStart, lineEnd), stateManager.file, stateManager.app);
  return update
    ? title.slice(0, lineStart) + update + title.slice(lineEnd)
    : setTaskMarker(title, checkboxIndex, task.symbol === ' ' ? stateManager.getDoneSymbol() : ' ');
}

export function Tags({
  tags,
  searchQuery,
  alwaysShow,
}: {
  tags?: string[];
  searchQuery?: string;
  alwaysShow?: boolean;
}) {
  const { stateManager } = useContext(KanbanContext);
  const getTagColor = useGetTagColorFn(stateManager);
  const search = useContext(SearchContext);
  const shouldShow = stateManager.useSetting('move-tags') || alwaysShow;

  if (!tags.length || !shouldShow) return null;

  return (
    <div className={c('item-tags')}>
      {tags.map((tag, i) => {
        const tagColor = getTagColor(tag);

        return (
          <a
            href={tag}
            onClick={(e) => {
              e.preventDefault();

              const tagAction = stateManager.getSetting('tag-action');
              if (search && tagAction === 'kanban') {
                search.search(tag, true);
                return;
              }

              (stateManager.app as unknown as {
              internalPlugins?: {
                getPluginById: (id: string) => { instance?: { openGlobalSearch: (q: string) => void } } | undefined;
              };
            }).internalPlugins
              ?.getPluginById('global-search')
              ?.instance?.openGlobalSearch(`tag:${tag}`);
            }}
            key={i}
            className={`tag ${c('item-tag')} ${
              searchQuery && tag.toLocaleLowerCase().contains(searchQuery) ? 'is-search-match' : ''
            }`}
            style={
              tagColor && {
                '--tag-color': tagColor.color,
                '--tag-background': tagColor.backgroundColor,
              }
            }
          >
            <span>{tag[0]}</span>
            {tag.slice(1)}
          </a>
        );
      })}
    </div>
  );
}

export const ItemContent = memo(function ItemContent({
  item,
  editState,
  setEditState,
  searchQuery,
  showMetadata = true,
  isStatic,
}: ItemContentProps) {
  const { view, stateManager, filePath, boardModifiers } = useContext(KanbanContext);
  const controller = stateManager.useSetting('checkbox-controller');
  const [checkboxPanel, setCheckboxPanel] = useState<{
    anchor: HTMLElement;
    index: number;
    current: string;
  } | null>(null);
  const closeCheckboxPanel = useCallback(() => setCheckboxPanel(null), []);
  useEffect(closeCheckboxPanel, [controller]);
  const getDateColor = useGetDateColorFn(stateManager);
  const titleRef = useRef<string | null>(null);

  useEffect(() => {
    if (editState === EditingState.complete) {
      if (titleRef.current !== null) {
        boardModifiers.updateItem(path, stateManager.updateItemContent(item, titleRef.current));
      }
      titleRef.current = null;
    } else if (editState === EditingState.cancel) {
      titleRef.current = null;
    }
  }, [editState, stateManager, item]);

  const path = useNestedEntityPath();
  const { onEditDate, onEditTime } = useDatePickers(item);
  const onEnter = useCallback(
    (cm: EditorView, mod: boolean, shift: boolean) => {
      if (!allowNewLine(stateManager, mod, shift)) {
        setEditState(EditingState.complete);
        return true;
      }
    },
    [stateManager]
  );

  const onWrapperClick = useCallback(
    (e: MouseEvent) => {
      if (e.targetNode.instanceOf(HTMLElement)) {
        if (e.targetNode.hasClass(c('item-metadata-date'))) {
          onEditDate(e);
        } else if (e.targetNode.hasClass(c('item-metadata-time'))) {
          onEditTime(e);
        }
      }
    },
    [onEditDate, onEditTime]
  );

  const onSubmit = useCallback(() => setEditState(EditingState.complete), []);

  const onEscape = useCallback(() => {
    setEditState(EditingState.cancel);
    return true;
  }, [item]);

  const onCheckboxContainerClick = useCallback(
    (e: MouseEvent) => {
      const target = e.targetNode;

      if (
        target.instanceOf(HTMLElement) &&
        (target.hasClass('task-list-item-checkbox') || target.hasClass(c('checkbox-input')))
      ) {
        if (target.dataset.src || target.closest('.markdown-embed')) {
          return;
        }

        // 在捕获阶段接管激活，支持键盘且阻止其它处理器重复写入。
        // Own activation during capture, including keyboard clicks, before foreign handlers write.
        applyCheckboxIndexes(e.currentTarget as HTMLElement);
        const checkboxIndex = parseInt(target.dataset.checkboxIndex, 10);
        if (!Number.isInteger(checkboxIndex)) return;
        e.preventDefault();
        e.stopPropagation();
        const checked = checkCheckbox(stateManager, item.data.titleRaw, checkboxIndex);
        const updated = stateManager.updateItemContent(item, checked);

        boardModifiers.updateItem(path, updated);
      }
    },
    [path, boardModifiers, stateManager, item]
  );

  const onCheckboxContextMenu = useCallback(
    (event: MouseEvent) => {
      const target = event.targetNode;
      if (
        !target.instanceOf(HTMLElement) ||
        !(target.hasClass('task-list-item-checkbox') || target.hasClass(c('checkbox-input')))
      )
        return;
      if (target.dataset.src || target.closest('.markdown-embed')) return;
      applyCheckboxIndexes(event.currentTarget as HTMLElement);
      const index = Number.parseInt(target.dataset.checkboxIndex, 10);
      if (!Number.isInteger(index)) return;
      const current =
        target.dataset.kanbanTask ??
        target.closest('li.task-list-item')?.getAttribute('data-task') ??
        ' ';
      if (controller !== 'external') {
        event.preventDefault();
        event.stopPropagation();
        setCheckboxPanel({ anchor: target, index, current });
        return;
      }
      showCheckboxStyleMenu(
        stateManager.app,
        event,
        current,
        (symbol) => {
          const content = checkCheckbox(stateManager, item.data.titleRaw, index, symbol);
          boardModifiers.updateItem(path, stateManager.updateItemContent(item, content));
        },
        view
      );
    },
    [view, controller, path, boardModifiers, stateManager, item]
  );

  if (!isStatic && isEditing(editState)) {
    return (
      <div className={c('item-input-wrapper')}>
        <MarkdownEditor
          editState={editState}
          className={c('item-input')}
          onEnter={onEnter}
          onEscape={onEscape}
          onSubmit={onSubmit}
          value={item.data.titleRaw}
          onChange={(update) => {
            if (update.docChanged) {
              titleRef.current = update.state.doc.toString().trim();
            }
          }}
        />
      </div>
    );
  }

  return (
    <div onClick={onWrapperClick} className={c('item-title')}>
      {checkboxPanel && controller !== 'external' && (
        <CheckboxPanel
          anchor={checkboxPanel.anchor}
          current={checkboxPanel.current}
          onClose={closeCheckboxPanel}
          onSelect={(symbol) => {
            const content = checkCheckbox(
              stateManager,
              item.data.titleRaw,
              checkboxPanel.index,
              symbol
            );
            boardModifiers.updateItem(path, stateManager.updateItemContent(item, content));
          }}
        />
      )}
      {isStatic ? (
        <MarkdownClonedPreviewRenderer
          entityId={item.id}
          className={c('item-markdown')}
          markdownString={item.data.title}
          searchQuery={searchQuery}
        />
      ) : (
        <MarkdownRenderer
          entityId={item.id}
          className={c('item-markdown')}
          markdownString={item.data.title}
          searchQuery={searchQuery}
          onClickCapture={onCheckboxContainerClick}
          onContextMenuCapture={onCheckboxContextMenu}
        />
      )}
      {showMetadata && (
        <div className={c('item-metadata')}>
          <RelativeDate item={item} stateManager={stateManager} />
          <DateAndTime
            item={item}
            stateManager={stateManager}
            filePath={filePath}
            getDateColor={getDateColor}
          />
          <InlineMetadata item={item} stateManager={stateManager} />
          <Tags tags={item.data.metadata.tags} searchQuery={searchQuery} />
        </div>
      )}
    </div>
  );
});
