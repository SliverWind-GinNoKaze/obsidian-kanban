import { Menu } from 'obsidian';
import { useContext } from 'preact/hooks';
import { toggleViewMenu } from 'src/helpers/viewMenu';
import { archiveViewIcon, kanbanIcon } from 'src/icons';
import { t } from 'src/lang/helpers';

import { Icon } from './Icon/Icon';
import { KanbanContext } from './context';
import { c } from './helpers';

export function BoardHeader({
  archiveVisible,
  archiveCount,
}: {
  archiveVisible: boolean;
  archiveCount: number;
}) {
  const { view, stateManager } = useContext(KanbanContext);
  const showSettings = stateManager.useSetting('show-board-settings');
  const showView = stateManager.useSetting('show-set-view');
  const showSearch = stateManager.useSetting('show-search');
  const showMarkdown = stateManager.useSetting('show-view-as-markdown');
  const showArchive = stateManager.useSetting('show-archive-all');
  const showList = stateManager.useSetting('show-add-list');

  const actions = [
    {
      id: 'archive',
      show: true,
      icon: archiveViewIcon,
      label: `${t('View archive')} (${archiveCount})`,
      pressed: archiveVisible,
      action: () => view.setArchiveView(!archiveVisible),
    },
    {
      id: 'settings',
      show: showSettings,
      icon: 'lucide-settings',
      label: t('Open board settings'),
      action: () => view.getBoardSettings(),
    },
    {
      id: 'view',
      show: showView,
      icon: 'lucide-view',
      label: t('Board view'),
      action: (event: MouseEvent) =>
        toggleViewMenu(view, event, () => view.addViewMenuItems(new Menu())),
    },
    {
      id: 'search',
      show: showSearch,
      icon: 'lucide-search',
      label: t('Search...'),
      action: () => {
        view.emitter.emit('hotkey', { commandId: 'editor:open-search' });
      },
    },
    {
      id: 'markdown',
      show: showMarkdown,
      icon: 'lucide-file-text',
      label: t('Open as markdown'),
      action: () => {
        view.openAsMarkdown();
      },
    },
    {
      id: 'archive',
      show: showArchive,
      icon: 'lucide-archive',
      label: t('Archive completed cards'),
      action: () => {
        void stateManager.archiveCompletedCards();
      },
    },
    {
      id: 'add-list',
      show: showList,
      icon: 'lucide-plus',
      label: t('Add a list'),
      action: () => {
        view.emitter.emit('showLaneForm', undefined);
      },
    },
  ];

  return (
    <div className={c('board-header')} role="group" aria-label={t('Board Header Buttons')}>
      <div className={c('board-header-title')}>
        <Icon name={kanbanIcon} />
        <span className={c('board-header-name')} dir="auto" title={view.file.basename}>
          {view.file.basename}
        </span>
      </div>
      <div className={c('board-header-actions')}>
        {actions
          .filter((action) => action.show)
          .map((action) => (
            <button
              key={action.icon}
              type="button"
              className={`${c('board-header-button')} ${c(
                `board-header-button-${action.id}`
              )} ${c('ignore-click-outside')} clickable-icon`}
              aria-label={action.label}
              aria-pressed={action.pressed}
              onClick={action.action}
            >
              <Icon name={action.icon} />
            </button>
          ))}
      </div>
    </div>
  );
}
