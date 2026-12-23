import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';

import type { KanbanSettings } from '../Settings';
import { getTaskMarkers } from '../helpers/taskProgress';
import {
  getTaskState,
  commonStates as groupStates,
  progressSegments,
  taskStates,
} from '../helpers/taskStates';
import { t } from '../lang/helpers';
import { benchmarkLabels as labels } from '../parsers/benchmark';
import { Icon } from './Icon/Icon';
import { CheckboxPanel } from './Item/CheckboxPanel';
import { HeaderRow } from './Lane/HeaderRow';
import { useLaneStyle } from './Lane/useLaneStyle';
import { KanbanContext } from './context';
import { c } from './helpers';
import type { Lane } from './types';

// 汇总只引用代表状态，图标由菜单共用的目录提供。 / Reuse the picker catalog for summary symbols.
const groupSymbols: string[] = groupStates.map((state) => state.symbol);
type Rules = NonNullable<KanbanSettings['benchmark']>;
const sortLabels = { progress: '完成度', asc: '百分比升序', desc: '百分比降序', custom: '自定义' };
type Sort = KanbanSettings['benchmarkSort'];

export function Benchmark({ lane, close }: { lane?: Lane; close: () => void }) {
  const { stateManager } = useContext(KanbanContext);
  const laneStyle = useLaneStyle();
  const board = stateManager.useState();
  const [draft, edit] = useState<Rules>(null);
  const [custom, setCustom] = useState(false);
  const [draftSort, setDraftSort] = useState<Sort>('progress');
  const [draftOrder, setDraftOrder] = useState<string[]>([]);
  const sort = draft ? draftSort : board.data.settings.benchmarkSort || 'progress';
  const order = draft ? draftOrder : board.data.settings.benchmarkOrder || [];
  const arranging = !!draft && sort === 'custom';
  const onlySelected = draft ? custom : !!board.data.settings.benchmarkOnlySelected;
  const [picker, setPicker] = useState<{ anchor: HTMLElement; symbol?: string }>(null);
  const pending = useRef<string>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!pending.current) return;
    const row = Array.from(content.current.querySelectorAll<HTMLElement>('.kb-rule')).find(
      (el) => el.dataset.symbol === pending.current
    );
    row?.scrollIntoView({ block: 'nearest' });
    row?.querySelector('input')?.focus({ preventScroll: true });
    pending.current = null;
  }, [draft]);
  const hideZero = board.data.settings.hideZeroCounts !== false;
  const showEmpty = !hideZero || !!draft;
  const saved = board.data.settings.benchmark || {};
  const rules = draft || saved;
  const allCounts = useMemo(() => {
    const map = new Map<string, number>();
    function add(s: string) {
      map.set(s, (map.get(s) || 0) + 1);
    }
    for (const column of lane ? [lane] : board.children) {
      for (const item of column.children) {
        add(item.data.checkChar || ' ');
        for (const task of getTaskMarkers(item.data.titleRaw)) add(task.symbol);
      }
    }
    return map;
  }, [lane, board.children]);
  // 选择范围只影响统计，不改动卡片或子任务。 / Filter the report without changing tasks.
  const counts = new Map<string, number>();
  const groups = labels.map(() => 0);
  let total = 0;
  Object.keys(rules).forEach((symbol) => counts.set(symbol, 0));
  for (const [symbol, n] of allCounts) {
    const state = getTaskState(symbol);
    const key = state.symbol === 'x' && rules.X && !rules.x ? 'X' : state.symbol;
    if (onlySelected && !rules[key]) continue;
    const group = rule(key).group;
    groups[group] += n;
    total += n;
    // 汇总按分组，明细按实际标记计数。 / Group totals and marker counts are separate.
    counts.set(key, (counts.get(key) || 0) + n);
  }
  function rule(s: string) {
    const state = getTaskState(s);
    const group = groupStates.findIndex((entry) => entry.group === state.group);
    return (
      rules[s] ??
      (s === 'X' ? rules.x : s === 'x' ? rules.X : undefined) ?? {
        name: state.symbol === s || s === 'X' ? t(state.label) : '其他',
        description: '',
        group: stateManager.isTaskSymbolComplete(s) ? groupSymbols.indexOf('x') : group,
      }
    );
  }
  // 默认统计无需写入标注。 / Only explicitly configured states become Markdown rules.
  const symbols = (
    draft && !arranging
      ? Object.keys(draft)
      : onlySelected
        ? Object.keys(rules)
        : Array.from(
            new Set([
              ...groupSymbols.map((s) => (s === 'x' && rules.X && !rules.x ? 'X' : s)),
              ...counts.keys(),
            ])
          )
  ).filter((symbol) => showEmpty || counts.get(symbol) > 0);
  const rank = (s: string) => {
    if (sort === 'custom') {
      const i = order.indexOf(s);
      return i < 0 ? order.length : i;
    }
    if (sort === 'progress')
      return -progressSegments.findIndex(({ index }) => index === rule(s).group);
    return (counts.get(s) || 0) * (sort === 'asc' ? 1 : -1);
  };
  symbols.sort((a, b) => rank(a) - rank(b));
  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= symbols.length) return;
    const next = symbols.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    setDraftOrder(next);
    const handle = content.current.querySelectorAll<HTMLButtonElement>('.kb-grip')[from];
    handle.ownerDocument.defaultView.requestAnimationFrame(() => {
      handle.focus({ preventScroll: true });
      handle.parentElement?.scrollIntoView({ block: 'nearest' });
    });
  }
  const choices = draft
    ? [...new Set([...taskStates.map((state) => state.symbol), ...allCounts.keys()])]
        .filter((s) => s !== 'X' && !(s in draft) && !(s === 'x' && 'X' in draft))
        .map(getTaskState)
    : [];
  function selectSymbol(s: string) {
    if (!draft || s in draft) return;
    const old = picker.symbol;
    const next = { ...draft };
    if (old) {
      delete next[old];
      setDraftOrder(order.map((key) => (key === old ? s : key)));
    }
    next[s] = old ? { ...rule(s), description: draft[old].description } : rule(s);
    pending.current = s;
    edit(next);
  }
  function summary() {
    return (
      <>
        <div className="kb-track">
          {progressSegments.map(({ key, index }) => {
            const n = groups[index];
            if (!n) return null;
            const text =
              labels[index] + ' ' + n + ' · ' + Math.round((n / total) * 1000) / 10 + '%';
            return (
              <span
                key={key}
                role="img"
                aria-label={text}
                className={c('progress-' + key)}
                style={{ flexGrow: n }}
              />
            );
          })}
        </div>
      </>
    );
  }
  const panel = (
    <div
      className={lane ? 'kb-bench kb-overlay' : c('lane') + ' kb-bench'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          if (draft) edit(null);
          else close();
        }
      }}
    >
      {!lane && (
        <div className={c('lane-header-wrapper') + ' kb-heading'}>
          <HeaderRow>
            <strong>
              {draft ? '统计规则' : '全板统计'} · {total}
            </strong>
            {draft ? (
              <>
                <button
                  type="button"
                  className="clickable-icon"
                  aria-label="取消"
                  onClick={() => edit(null)}
                >
                  <Icon name="lucide-x" />
                </button>
                <button
                  type="button"
                  className="clickable-icon kb-save"
                  aria-label="保存统计规则"
                  disabled={custom && !Object.keys(draft).length}
                  onClick={() => {
                    stateManager.setState((b) => ({
                      ...b,
                      data: {
                        ...b.data,
                        settings: {
                          ...b.data.settings,
                          benchmark: draft,
                          benchmarkSort: draftSort,
                          benchmarkOrder: draftOrder,
                          benchmarkOnlySelected: custom,
                        },
                      },
                    }));
                    edit(null);
                  }}
                >
                  <Icon name="lucide-check" />
                </button>
              </>
            ) : (
              <>
                <button
                  className="clickable-icon"
                  type="button"
                  aria-label={hideZero ? '显示零计数状态' : '隐藏零计数状态'}
                  onClick={() =>
                    stateManager.setState((b) => ({
                      ...b,
                      data: {
                        ...b.data,
                        settings: { ...b.data.settings, hideZeroCounts: !hideZero },
                      },
                    }))
                  }
                >
                  <Icon name={hideZero ? 'lucide-eye-off' : 'lucide-eye'} />
                </button>
                <button
                  className="clickable-icon"
                  aria-label="编辑统计规则"
                  onClick={() => {
                    setDraftSort(sort);
                    setDraftOrder(order);
                    setCustom(onlySelected);
                    edit({ ...saved });
                  }}
                >
                  <Icon name="lucide-pencil" />
                </button>
                <button className="clickable-icon" aria-label="收起" onClick={close}>
                  <Icon name="lucide-x" />
                </button>
              </>
            )}
          </HeaderRow>
          {summary()}
        </div>
      )}
      <div className="kb-content" ref={content}>
        {lane && (
          <section className="kb-summary">
            <strong>总计 · {total}</strong>
            {summary()}
          </section>
        )}
        <div className="kb-toolbar">
          {draft ? (
            <div className="kb-scope">
              <label>
                <input
                  type="checkbox"
                  checked={custom}
                  onChange={(e) => setCustom(e.currentTarget.checked)}
                />
                仅统计已选状态
              </label>
              <small>
                {custom
                  ? symbols.length
                    ? '未选状态不计入全板和各列的总数及占比。'
                    : '请从下方添加至少一个状态。'
                  : '统计全部状态。可单独修改名称、描述和分组。'}
              </small>
            </div>
          ) : onlySelected ? (
            <small>仅统计已选状态</small>
          ) : (
            !lane && <small>卡片与子任务（不含归档）</small>
          )}
          {!lane && (
            <label className="kb-sort">
              <Icon
                name={
                  sort === 'custom'
                    ? 'lucide-grip-vertical'
                    : sort === 'desc'
                      ? 'lucide-arrow-down'
                      : sort === 'asc'
                        ? 'lucide-arrow-up'
                        : 'lucide-list-ordered'
                }
              />
              {sortLabels[sort]}
              <Icon name="lucide-chevron-down" />
              <select
                aria-label="明细排序"
                value={sort}
                onChange={(e) => {
                  const value = e.currentTarget.value as Sort;
                  if (draft) setDraftSort(value);
                  else
                    stateManager.setState((b) => ({
                      ...b,
                      data: { ...b.data, settings: { ...b.data.settings, benchmarkSort: value } },
                    }));
                }}
              >
                {Object.entries(sortLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {arranging && <small>拖动手柄或用 ↑ ↓ 调整顺序，保存后生效。</small>}
        {symbols.map((s, index) => {
          const r = rule(s);
          const state = getTaskState(s);
          const count = counts.get(s) || 0;
          const fraction = total ? count / total : 0;
          const change = (patch: Partial<typeof r>) => edit({ ...draft, [s]: { ...r, ...patch } });
          const editable = !!draft?.[s];
          const row = (
            <div className="kb-rule" key={s} data-symbol={s}>
              {editable ? (
                <button
                  type="button"
                  className={'clickable-icon ' + c('checkbox-state-' + state.group)}
                  aria-label={'更换状态 [' + s + ']'}
                  disabled={!choices.length}
                  onClick={(e) => setPicker({ anchor: e.currentTarget, symbol: s })}
                >
                  <Icon name={'lucide-' + state.icon} />
                </button>
              ) : (
                <span className={c('checkbox-state-' + state.group)} aria-label={'[' + s + ']'}>
                  <Icon name={'lucide-' + state.icon} />
                </span>
              )}
              {editable ? (
                <>
                  <input
                    type="text"
                    aria-label="名称"
                    placeholder="名称"
                    value={r.name}
                    onInput={(e) => change({ name: e.currentTarget.value })}
                  />
                  <input
                    type="text"
                    aria-label="描述"
                    placeholder="描述（可选）"
                    value={r.description}
                    onInput={(e) => change({ description: e.currentTarget.value })}
                  />
                  <select
                    aria-label="统计状态"
                    value={r.group}
                    onChange={(e) => change({ group: Number(e.currentTarget.value) })}
                  >
                    {labels.map((label, i) => (
                      <option key={i} value={i}>
                        {label}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <strong>{r.name || '未命名'}</strong>
                  <small>
                    {[groupSymbols[r.group] !== state.symbol && labels[r.group], r.description]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                  <span className="kb-share">{Math.round(fraction * 1000) / 10}%</span>
                </>
              )}
              {editable ? (
                <button
                  type="button"
                  className="clickable-icon"
                  aria-label={'移除标注 [' + s + ']'}
                  onClick={() => {
                    const next = { ...draft };
                    delete next[s];
                    edit(next);
                  }}
                >
                  <Icon name="lucide-trash-2" />
                </button>
              ) : (
                <>
                  <b>{count}</b>
                  <span
                    aria-hidden="true"
                    className={'kb-fill ' + c('progress-' + groupStates[r.group].group)}
                    style={{ width: fraction * 100 + '%' }}
                  />
                </>
              )}
            </div>
          );
          if (!arranging) return row;
          return (
            <div className="kb-sort-row" key={s}>
              <SortGrip name={r.name} index={index} move={move} />
              {row}
            </div>
          );
        })}
      </div>
      {draft && (
        <footer className="kb-footer">
          <button
            type="button"
            disabled={!choices.length}
            aria-haspopup="dialog"
            onClick={(e) => setPicker({ anchor: e.currentTarget })}
          >
            <Icon name="lucide-plus" />
            {choices.length ? '添加状态' : '已添加全部状态'}
          </button>
          {picker && choices.length > 0 && (
            <CheckboxPanel
              anchor={picker.anchor}
              choices={choices}
              current=""
              onSelect={selectSymbol}
              onClose={() => setPicker(null)}
            />
          )}
        </footer>
      )}
    </div>
  );
  if (lane) return panel;
  return (
    <div
      className={c('lane-wrapper') + ' kb-total' + (draft ? ' kb-editing' : '')}
      style={laneStyle}
    >
      {panel}
    </div>
  );
}

function SortGrip({
  name,
  index,
  move,
}: {
  name: string;
  index: number;
  move: (from: number, to: number) => void;
}) {
  const drag = useRef<{
    id: number;
    stop: () => void;
    target: number;
    destination: (y: number) => number;
  }>(null);
  useLayoutEffect(() => () => drag.current?.stop(), []);
  return (
    <button
      type="button"
      className="clickable-icon kb-grip"
      aria-label={`调整 ${name} 顺序，上下方向键移动`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && drag.current) {
          e.stopPropagation();
          drag.current.stop();
        }
        if (!drag.current && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.stopPropagation();
          e.preventDefault();
          move(index, index + (e.key === 'ArrowUp' ? -1 : 1));
        }
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || drag.current) return;
        e.stopPropagation();
        const button = e.currentTarget;
        const row = button.parentElement;
        const list = row.parentElement;
        const rows = Array.from(list.querySelectorAll<HTMLElement>('.kb-sort-row'));
        const win = button.ownerDocument.defaultView;
        button.focus({ preventScroll: true });
        button.setPointerCapture(e.pointerId);
        let frame: number;
        let y = e.clientY;
        const update = (event: PointerEvent) => {
          if (event.pointerId === e.pointerId) y = event.clientY;
        };
        const destination = (y: number) =>
          rows.filter((el, i) => {
            const rect = el.getBoundingClientRect();
            return i !== index && y > rect.top + rect.height / 2;
          }).length;
        function tick() {
          const bounds = list.getBoundingClientRect();
          if (y < bounds.top + 24) list.scrollTop -= 7;
          else if (y > bounds.bottom - 24) list.scrollTop += 7;
          const target = destination(y);
          if (target !== drag.current.target) {
            rows[drag.current.target].removeAttribute('data-drop');
            drag.current.target = target;
            if (target !== index) rows[target].dataset.drop = target < index ? 'before' : 'after';
          }
          frame = win.requestAnimationFrame(tick);
        }
        button.addEventListener('pointermove', update);
        row.classList.add('is-dragging');
        drag.current = {
          id: e.pointerId,
          destination,
          target: index,
          stop: () => {
            win.cancelAnimationFrame(frame);
            button.removeEventListener('pointermove', update);
            row.classList.remove('is-dragging');
            rows[drag.current.target].removeAttribute('data-drop');
            drag.current = null;
          },
        };
        tick();
      }}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        const { destination, stop } = drag.current;
        const target = destination(e.clientY);
        stop();
        move(index, target);
      }}
      onLostPointerCapture={() => drag.current?.stop()}
      onPointerCancel={() => drag.current?.stop()}
    >
      <Icon name="lucide-grip-vertical" />
    </button>
  );
}
