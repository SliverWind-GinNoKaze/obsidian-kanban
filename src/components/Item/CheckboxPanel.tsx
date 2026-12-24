import { Fragment, createPortal } from 'preact/compat';
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { commonStates, getTaskState, taskStates } from 'src/helpers/taskStates';
import { hideWindowMenu } from 'src/helpers/viewMenu';
import { t } from 'src/lang/helpers';

import { Icon } from '../Icon/Icon';
import { KanbanContext } from '../context';
import { c } from '../helpers';

interface CheckboxPanelProps {
  anchor: HTMLElement;
  current: string;
  choices?: readonly ReturnType<typeof getTaskState>[];
  onSelect: (symbol: string) => void;
  onClose: () => void;
}

export function CheckboxPanel({
  anchor,
  current,
  onSelect,
  onClose,
  choices: available,
}: CheckboxPanelProps) {
  const { stateManager } = useContext(KanbanContext);
  const legacy = stateManager.useSetting('configured-checkboxes-only');
  // 默认展示全部状态，已配置规则时再分组。 / Show every state by default; split groups when rules exist.
  const mode = stateManager.useSetting('checkbox-options') ?? (legacy ? 'configured' : 'all');
  const rules = stateManager.useSetting('benchmark');
  const ruleSymbols = !available && rules ? Object.keys(rules) : [];
  // 添加标注时始终使用编辑器给出的候选项。 / The editor must still offer unconfigured states.
  const configured = mode === 'configured' ? ruleSymbols : [];
  const configuredChoices = Array.from(
    new Map(ruleSymbols.map((symbol) => {
      const state = getTaskState(symbol);
      return [state.symbol, state] as const;
    })).values()
  );
  let choices: readonly ReturnType<typeof getTaskState>[];
  if (available) {
    choices = available;
  } else if (mode === 'common' || (mode === 'configured' && !configured.length)) {
    choices = commonStates;
  } else if (mode === 'configured') {
    choices = configured.map(getTaskState);
  } else if (ruleSymbols.length) {
    const configuredSet = new Set(configuredChoices.map((state) => state.symbol));
    const unconfigured = taskStates.filter((state) => !configuredSet.has(state.symbol));
    choices = [...configuredChoices, ...unconfigured];
  } else {
    choices = taskStates;
  }
  // 仅默认“全部”模式且确有未配置项时插入分隔线。 / Insert a separator only when both groups are present.
  const splitAt =
    !available && mode === 'all' && ruleSymbols.length && configuredChoices.length < choices.length
      ? configuredChoices.length
      : -1;
  const caption = (state: ReturnType<typeof getTaskState>) =>
    (!available &&
      rules &&
      (rules[state.symbol] ?? (state.symbol === 'x' ? rules.X : undefined))?.name) ||
    t(state.label);
  const [preview, setPreview] = useState(
    choices.find((state) => state.symbol === getTaskState(current).symbol) ?? choices[0]
  );
  const panelRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const doc = anchor.ownerDocument;
    const win = doc.defaultView;
    if (!panel || !win) return;
    hideWindowMenu(doc);
    doc.addEventListener('kanban-menu-open', onClose);
    // 使用 body 内固定定位而非原生 popover 顶层，保证工具提示可见且点击不会立即关闭。
    // Use a fixed body portal instead of a native popover top layer so tooltips stay visible
    // and the click that follows a long press does not light-dismiss the panel.
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      panel.setCssProps({
        '--checkbox-panel-left': `${Math.max(8, Math.min(rect.right + 4, win.innerWidth - panel.offsetWidth - 8))}px`,
        '--checkbox-panel-top': `${Math.max(8, Math.min(rect.bottom + 4, win.innerHeight - panel.offsetHeight - 8))}px`,
      });
    };
    position();
    (
      panel.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
      panel.querySelector<HTMLButtonElement>('button')
    )?.focus({ preventScroll: true });
    const dismiss = (event: Event) => {
      if (event.target && !panel.contains(event.target as Node) && event.target !== anchor)
        onClose();
    };
    const resize = () => onClose();
    const scroll = (event: Event) => {
      if (!panel.contains(event.target as Node)) position();
    };
    doc.addEventListener('pointerdown', dismiss, true);
    doc.addEventListener('scroll', scroll, true);
    win.addEventListener('resize', resize);
    return () => {
      doc.removeEventListener('kanban-menu-open', onClose);
      doc.removeEventListener('pointerdown', dismiss, true);
      doc.removeEventListener('scroll', scroll, true);
      win.removeEventListener('resize', resize);
    };
  }, [anchor, onClose, choices.length]);

  return createPortal(
    <div
      ref={panelRef}
      className={`${c('checkbox-panel')} ${c('ignore-click-outside')}`}
      role="dialog"
      aria-label={t('Card status')}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
          anchor.focus({ preventScroll: true });
          return;
        }
        const buttons = Array.from(panelRef.current.querySelectorAll<HTMLButtonElement>('button'));
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        const delta: Record<string, number> = {
          ArrowRight: 1,
          ArrowLeft: -1,
          ArrowDown: 4,
          ArrowUp: -4,
        };
        if (event.key in delta || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (index + (delta[event.key] % buttons.length) + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }
      }}
    >
      {choices.map((state, index) => (
        <Fragment key={state.symbol}>
          {index === splitAt && (
            <span className={c('checkbox-divider')} role="separator" />
          )}
          <button
            type="button"
            aria-label={`${caption(state)} [${state.symbol}]`}
            onPointerEnter={() => setPreview(state)}
            onFocus={() => setPreview(state)}
            aria-pressed={current ? getTaskState(current).symbol === state.symbol : undefined}
            className={c(`checkbox-state-${state.group}`)}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(state.symbol);
              onClose();
              anchor.focus({ preventScroll: true });
            }}
          >
            <span aria-hidden="true">
              <Icon name={`lucide-${state.icon}`} />
            </span>
          </button>
        </Fragment>
      ))}
      <div className={c('checkbox-preview')} aria-hidden="true">
        <strong>{caption(preview)}</strong>
        <code>[{preview.symbol}]</code>
      </div>
    </div>,
    anchor.ownerDocument.body
  );
}
