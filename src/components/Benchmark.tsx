import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';

import type { KanbanSettings } from '../Settings';
import { getTaskMarkers } from '../helpers/taskProgress';
import { getTaskState, commonStates as groupStates, taskStates } from '../helpers/taskStates';
import { t } from '../lang/helpers';
import { benchmarkLabels as labels } from '../parsers/benchmark';
import { Icon } from './Icon/Icon';
import { CheckboxPanel } from './Item/CheckboxPanel';
import { useLaneStyle } from './Lane/useLaneStyle';
import { KanbanContext } from './context';
import { c } from './helpers';
import type { Lane } from './types';

// 汇总只引用代表状态，图标由菜单共用的目录提供。 / Reuse the picker catalog for summary symbols.
const groupSymbols: string[] = groupStates.map((state) => state.symbol);
type Rules = NonNullable<KanbanSettings['benchmark']>;
export function Benchmark({ lane, close }: { lane?: Lane; close: () => void }) {
  const { stateManager } = useContext(KanbanContext);
  const laneStyle = useLaneStyle();
  const board = stateManager.useState();
  const [draft, edit] = useState<Rules>(null);
  const [custom, setCustom] = useState(false);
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
  if (onlySelected) Object.keys(rules).forEach((symbol) => counts.set(symbol, 0));
  for (const [symbol, n] of allCounts) {
    const state = getTaskState(symbol);
    const key = state.symbol === 'x' && rules.X && !rules.x ? 'X' : state.symbol;
    if (onlySelected && !rules[key]) continue;
    const group = rule(key).group;
    groups[group] += n;
    total += n;
    const target = rules[key] || groupSymbols.includes(key) ? key : groupSymbols[group];
    counts.set(target, (counts.get(target) || 0) + n);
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
    draft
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
  const choices = draft
    ? [...new Set([...taskStates.map((state) => state.symbol), ...allCounts.keys()])]
        .filter((s) => s !== 'X' && !(s in draft) && !(s === 'x' && 'X' in draft))
        .map(getTaskState)
    : [];
  function selectSymbol(s: string) {
    if (!draft || s in draft) return;
    const old = picker.symbol;
    const next = { ...draft };
    if (old) delete next[old];
    next[s] = old ? { ...rule(s), description: draft[old].description } : rule(s);
    pending.current = s;
    edit(next);
  }
  function summary() {
    return (
      <section className="kb-summary">
        <strong>总计 · {total}</strong>
        <div className="kb-track">
          {groups.map((n, i) => (
            <span
              key={i}
              className={c('progress-' + groupStates[i].group)}
              style={{ flexGrow: n }}
            />
          ))}
        </div>
        <div className="kb-legend">
          {groups.map(
            (n, i) =>
              (showEmpty || n > 0) && (
                <span key={i}>
                  <span aria-hidden="true" className={c('checkbox-state-' + groupStates[i].group)}>
                    <Icon name={'lucide-' + groupStates[i].icon} />
                  </span>
                  {labels[i]} {n} · {total ? Math.round((n / total) * 1000) / 10 : 0}%
                </span>
              )
          )}
        </div>
      </section>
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
          <strong>{draft ? '统计规则' : '全板统计'}</strong>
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
        </div>
      )}
      <div className="kb-content" ref={content}>
        {summary()}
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
          !lane && <small>统计全部卡片和子任务，不含归档。</small>
        )}
        {symbols.map((s) => {
          const r = rule(s);
          const state = getTaskState(s);
          const change = (patch: Partial<typeof r>) => edit({ ...draft, [s]: { ...r, ...patch } });
          return (
            <div className="kb-rule" key={s} data-symbol={s}>
              {draft ? (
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
              {draft ? (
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
                  <small>{r.description}</small>
                  <span>{labels[r.group]}</span>
                </>
              )}
              {draft ? (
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
                <b>{counts.get(s) || 0}</b>
              )}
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
