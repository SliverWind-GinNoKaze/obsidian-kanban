import { useContext, useMemo } from 'preact/hooks';
import { frontmatterKey } from 'src/parsers/common';

import { KanbanContext } from '../context';

export function useLaneStyle() {
  const { stateManager, view } = useContext(KanbanContext);
  const mode = view.useViewState(frontmatterKey);
  const width = stateManager.useSetting('lane-width');
  const fullList = stateManager.useSetting('full-list-lane-width');
  const full = mode === 'list' && fullList;
  return useMemo(
    () => (full || width ? { width: full ? '100%' : width + 'px' } : undefined),
    [full, width]
  );
}
