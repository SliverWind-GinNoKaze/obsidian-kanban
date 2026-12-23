import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

import { c } from '../helpers';

// Measure natural row heights, independent of the shared minimum on the outer headers.
// 测量标题内容的自然高度，避免外层最小高度阻止标题缩短后回缩。
const boards = new WeakMap<
  HTMLElement,
  { observer: ResizeObserver; heights: Map<Element, number>; sync: () => void }
>();

export function HeaderRow({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    const board = row.closest<HTMLElement>('.' + c('horizontal'));
    if (!board || typeof ResizeObserver === 'undefined') return;
    let state = boards.get(board);
    if (!state) {
      const heights = new Map<Element, number>();
      const sync = () => {
        const height = Math.max(0, ...heights.values());
        if (height) board.style.setProperty('--kanban-header-content-height', height + 'px');
        else board.style.removeProperty('--kanban-header-content-height');
      };
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) heights.set(entry.target, Math.ceil(entry.contentRect.height));
        sync();
      });
      state = { observer, heights, sync };
      boards.set(board, state);
    }
    state.observer.observe(row);
    return () => {
      state.observer.unobserve(row);
      state.heights.delete(row);
      state.sync();
    };
  }, []);
  return (
    <div className={c('header-row')} ref={ref}>
      {children}
    </div>
  );
}
