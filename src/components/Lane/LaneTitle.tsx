import { EditorView, ViewUpdate } from '@codemirror/view';
import classcat from 'classcat';
import {
  Dispatch,
  StateUpdater,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'preact/hooks';
import { laneTitleWithMaxItems } from 'src/helpers';
import { getLaneCompletion } from 'src/helpers/taskProgress';
import { t } from 'src/lang/helpers';

import { MarkdownEditor, allowNewLine } from '../Editor/MarkdownEditor';
import { MarkdownRenderer } from '../MarkdownRenderer/MarkdownRenderer';
import { KanbanContext } from '../context';
import { c } from '../helpers';
import { EditState, EditingState, Lane, isEditing } from '../types';

export interface LaneTitleProps {
  title: string;
  maxItems?: number;
  editState: EditState;
  setEditState: Dispatch<StateUpdater<EditState>>;
  onChange: (str: string) => void;
  id: string;
}

function CompletionPill({ done, total, label }: { done: number; total: number; label: string }) {
  const text = `${done}/${total}`;
  return (
    <div className={c('lane-count-pill')} title={`${label}: ${text}`}>
      <progress
        className={c('count-ring')}
        max={Math.max(total, 1)}
        value={done}
        aria-label={label}
        aria-valuetext={text}
        ref={(element) =>
          element?.setCssProps({ '--kanban-ring-value': String(total ? (done / total) * 100 : 0) })
        }
      />
      <span aria-hidden="true">{text}</span>
    </div>
  );
}

export function LaneLimitCounter({ lane, editState }: { lane: Lane; editState: EditState }) {
  const { stateManager } = useContext(KanbanContext);
  const hideCount = stateManager.useSetting('hide-card-count');
  const controller = stateManager.useSetting('checkbox-controller');
  const counts = useMemo(
    () => getLaneCompletion(lane, (symbol) => stateManager.isTaskSymbolComplete(symbol)),
    [lane.children, stateManager, controller]
  );
  const maxItems = lane.data.maxItems;
  if (hideCount || isEditing(editState) || lane.data.skipProgress) return null;
  return (
    <div
      className={classcat([
        c('lane-title-count'),
        { 'wip-exceeded': maxItems && maxItems < counts.cardsTotal },
      ])}
      title={maxItems > 0 ? `${t('List capacity')}: ${counts.cardsTotal}/${maxItems}` : undefined}
    >
      <CompletionPill
        done={counts.cardsDone}
        total={counts.cardsTotal}
        label={t('Card completion')}
      />
      <CompletionPill
        done={counts.checkboxesDone}
        total={counts.checkboxesTotal}
        label={t('Checkbox completion')}
      />
    </div>
  );
}

export function LaneTitle({ maxItems, editState, setEditState, title, onChange }: LaneTitleProps) {
  const { stateManager } = useContext(KanbanContext);
  const titleRef = useRef<string | null>(null);

  useEffect(() => {
    if (editState === EditingState.complete) {
      if (titleRef.current !== null) onChange(titleRef.current);
      titleRef.current = null;
    } else if (editState === EditingState.cancel && titleRef.current !== null) {
      titleRef.current = null;
    }
  }, [editState]);

  const onUpdate = useCallback((update: ViewUpdate) => {
    if (update.docChanged) {
      titleRef.current = update.state.doc.toString().trim();
    }
  }, []);
  const onEnter = useCallback(
    (cm: EditorView, mod: boolean, shift: boolean) => {
      if (!allowNewLine(stateManager, mod, shift)) {
        setEditState(EditingState.complete);
        return true;
      }
    },
    [setEditState, stateManager]
  );
  const onSubmit = useCallback(() => setEditState(EditingState.complete), [setEditState]);
  const onEscape = useCallback(() => setEditState(EditingState.cancel), [setEditState]);

  return (
    <div className={c('lane-title')}>
      {isEditing(editState) ? (
        <MarkdownEditor
          editState={editState}
          className={c('lane-input')}
          onChange={onUpdate}
          onEnter={onEnter}
          onEscape={onEscape}
          onSubmit={onSubmit}
          value={laneTitleWithMaxItems(title, maxItems)}
        />
      ) : (
        <div className={c('lane-title-text')}>
          <MarkdownRenderer markdownString={title} />
        </div>
      )}
    </div>
  );
}
