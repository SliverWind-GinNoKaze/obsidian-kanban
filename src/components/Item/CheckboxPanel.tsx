import { createPortal } from 'preact/compat';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { getTaskState, taskStates } from 'src/helpers/taskStates';
import { hideWindowMenu } from 'src/helpers/viewMenu';
import { t } from 'src/lang/helpers';

import { Icon } from '../Icon/Icon';
import { c } from '../helpers';

interface CheckboxPanelProps {
  anchor: HTMLElement;
  current: string;
  onSelect: (symbol: string) => void;
  onClose: () => void;
}

export function CheckboxPanel({ anchor, current, onSelect, onClose }: CheckboxPanelProps) {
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
  }, [anchor, onClose]);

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
          ArrowDown: 6,
          ArrowUp: -6,
        };
        if (event.key in delta || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (index + delta[event.key] + buttons.length) % buttons.length;
          buttons[next]?.focus({ preventScroll: true });
        }
      }}
    >
      {taskStates.map((state) => (
        <button
          type="button"
          key={state.symbol}
          aria-label={`${t(state.label)} [${state.symbol}]`}
          title={`${t(state.label)} [${state.symbol}]`}
          aria-pressed={getTaskState(current).symbol === state.symbol}
          className={c(`checkbox-state-${state.group}`)}
          onClick={(event) => {
            event.stopPropagation();
            onSelect(state.symbol);
            onClose();
            anchor.focus({ preventScroll: true });
          }}
        >
          <Icon name={`lucide-${state.icon}`} />
        </button>
      ))}
    </div>,
    anchor.ownerDocument.body
  );
}
