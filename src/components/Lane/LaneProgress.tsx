import { useContext, useMemo } from 'preact/hooks';
import { getTaskMarkers } from 'src/helpers/taskProgress';
import { TaskGroup, getTaskState } from 'src/helpers/taskStates';
import { t } from 'src/lang/helpers';

import { KanbanContext } from '../context';
import { c } from '../helpers';
import { Lane } from '../types';

const groups: {
  key: TaskGroup;
  label: 'Completed' | 'In progress' | 'Abandoned' | 'Planned' | 'Not started';
}[] = [
  { key: 'completed', label: 'Completed' },
  { key: 'inProgress', label: 'In progress' },
  { key: 'abandoned', label: 'Abandoned' },
  { key: 'planned', label: 'Planned' },
  { key: 'notStarted', label: 'Not started' },
];

export function LaneProgress({ lane }: { lane: Lane }) {
  const { stateManager } = useContext(KanbanContext);
  const enabled = stateManager.useSetting('show-lane-progress');
  const controller = stateManager.useSetting('checkbox-controller');
  const { counts, total } = useMemo(() => {
    const counts: Record<TaskGroup, number> = {
      completed: 0,
      inProgress: 0,
      abandoned: 0,
      planned: 0,
      notStarted: 0,
    };
    for (const item of lane.children) {
      const group = stateManager.isTaskComplete(item)
        ? 'completed'
        : getTaskState(item.data.checkChar).group;
      counts[group]++;
      // 子条目任务同样计入进度条。 / Nested sub-tasks count toward the progress bar too.
      for (const task of getTaskMarkers(item.data.titleRaw)) {
        const taskGroup = stateManager.isTaskSymbolComplete(task.symbol)
          ? 'completed'
          : getTaskState(task.symbol).group;
        counts[taskGroup]++;
      }
    }
    const total = groups.reduce((sum, { key }) => sum + counts[key], 0);
    return { counts, total };
  }, [lane.children, stateManager, controller]);
  if (!enabled) return null;
  const summary = `${groups
    .map(({ key, label }) => `${t(label)}: ${counts[key]}`)
    .join(', ')}, ${t('Total')}: ${total}`;
  return (
    <div className={c('lane-progress')} title={summary}>
      <progress
        className={c('lane-progress-value')}
        aria-label={t('Show lane progress')}
        max={Math.max(total, 1)}
        value={counts.completed}
        aria-valuetext={summary}
      />
      {groups.map(({ key }) => (
        <span
          key={key}
          className={c(`progress-${key}`)}
          aria-hidden="true"
          ref={(element) => element?.setCssStyles({ flexGrow: String(counts[key]) })}
        />
      ))}
    </div>
  );
}
