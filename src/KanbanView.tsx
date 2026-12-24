import EventEmitter from 'eventemitter3';
import update from 'immutability-helper';
import {
  HoverParent,
  HoverPopover,
  Menu,
  Notice,
  Platform,
  TFile,
  TextFileView,
  ViewStateResult,
  WorkspaceLeaf,
} from 'obsidian';

import { KanbanFormat, KanbanSettings, KanbanViewSettings, SettingsModal } from './Settings';
import { Kanban } from './components/Kanban';
import { BasicMarkdownRenderer } from './components/MarkdownRenderer/MarkdownRenderer';
import { Board } from './components/types';
import { getParentWindow } from './dnd/util/getWindow';
import { gotoNextDailyNote, gotoPrevDailyNote, hasFrontmatterKeyRaw } from './helpers';
import { bindMarkdownEvents } from './helpers/renderMarkdown';
import { PromiseQueue } from './helpers/util';
import { hideViewMenu } from './helpers/viewMenu';
import { archiveViewIcon, kanbanIcon } from './icons';
import { t } from './lang/helpers';
import KanbanPlugin from './main';
import { frontmatterKey } from './parsers/common';

export const kanbanViewType = 'kanban';
export { kanbanIcon } from './icons';

export class KanbanView extends TextFileView implements HoverParent {
  plugin: KanbanPlugin;
  hoverPopover: HoverPopover | null;
  emitter: EventEmitter;

  previewCache: Map<string, BasicMarkdownRenderer>;
  previewQueue: PromiseQueue;

  activeEditor: import('obsidian').MarkdownFileInfo;
  viewSettings: KanbanViewSettings = {};
  isArchiveVisible = false;

  get isPrimary(): boolean {
    return this.plugin.getStateManager(this.file)?.getAView() === this;
  }

  get id(): string {
    return `${this.leaf.id}:::${this.file?.path}`;
  }

  get isShiftPressed(): boolean {
    return this.plugin.isShiftPressed;
  }

  constructor(leaf: WorkspaceLeaf, plugin: KanbanPlugin) {
    super(leaf);
    this.plugin = plugin;
    this.emitter = new EventEmitter();
    this.previewCache = new Map();

    this.previewQueue = new PromiseQueue(() => this.emitter.emit('queueEmpty'));

    this.emitter.on('hotkey', ({ commandId }) => {
      switch (commandId) {
        case 'daily-notes:goto-prev': {
          gotoPrevDailyNote(this.app, this.file);
          break;
        }
        case 'daily-notes:goto-next': {
          gotoNextDailyNote(this.app, this.file);
          break;
        }
      }
    });

    bindMarkdownEvents(this);
  }

  async prerender(board: Board) {
    const generation = this.previewGeneration;
    board.children.forEach((lane) => {
      lane.children.forEach((item) => {
        if (this.previewCache.has(item.id)) return;

        this.previewQueue.add(async () => {
          if (generation !== this.previewGeneration) return;
          const preview = this.addChild(new BasicMarkdownRenderer(this, item.data.title));
          this.previewCache.set(item.id, preview);
          await preview.renderCapability.promise;
        });
      });
    });

    if (this.previewQueue.isRunning) {
      await new Promise((res) => {
        this.emitter.once('queueEmpty', res);
      });
    }
  }

  private previewGeneration = 0;

  private clearPreviewCache() {
    for (const preview of this.previewCache.values()) {
      if (preview) this.removeChild(preview);
    }
    this.previewCache.clear();
  }

  validatePreviewCache(board: Board) {
    const seenKeys = new Set<string>();
    board.data.archive.forEach((item) => seenKeys.add(`archive:${item.id}`));
    board.children.forEach((lane) => {
      seenKeys.add(lane.id);
      lane.children.forEach((item) => {
        seenKeys.add(item.id);
      });
    });

    for (const k of this.previewCache.keys()) {
      if (!seenKeys.has(k)) {
        this.removeChild(this.previewCache.get(k));
        this.previewCache.delete(k);
      }
    }
  }

  setView(view: KanbanFormat) {
    hideViewMenu(this);
    this.setArchiveView(false);
    this.setViewState(frontmatterKey, view);
    const stateManager = this.plugin.stateManagers.get(this.file);
    // 同步内存快照，防止下一次卡片保存覆盖刚切换的视图。
    // Keep the board snapshot current so the next card save cannot revert the chosen view.
    stateManager.setState(
      (board) =>
        update(board, {
          data: {
            settings: { [frontmatterKey]: { $set: view } },
            frontmatter: { [frontmatterKey]: { $set: view } },
          },
        }),
      false
    );
    void this.app.fileManager
      .processFrontMatter(this.file, (frontmatter) => {
        (frontmatter as Record<string, unknown>)[frontmatterKey] = view;
      })
      .catch((error) => {
        console.error('[obsidian-kanban] Failed to save view format', error);
        new Notice(t('Something went wrong'));
      });
  }

  setArchiveView(visible: boolean) {
    this.isArchiveVisible = visible;
    this.emitter.emit('archive-view', visible);
  }

  addArchiveMenuItem(menu: Menu) {
    menu.addItem((item) =>
      item
        .setTitle(`${t('View archive')} (${this.getBoard().data.archive.length})`)
        .setIcon(archiveViewIcon)
        .setSection('view-actions')
        .setChecked(this.isArchiveVisible)
        .onClick(() => this.setArchiveView(true))
    );
    return menu;
  }

  addViewMenuItems(menu: Menu, includeArchive = true) {
    const current = this.getViewState(frontmatterKey);
    const options = [
      ['board', 'View as board', kanbanIcon],
      ['table', 'View as table', 'lucide-table'],
      ['list', 'View as list', 'lucide-server'],
    ] as const;
    options.forEach(([format, title, icon]) => {
      menu.addItem((item) =>
        item
          .setTitle(t(title))
          .setIcon(icon)
          .setSection('view-actions')
          .setChecked(
            !(this.isArchiveVisible && current === 'table') &&
              (current === format || (format === 'board' && current === 'basic'))
          )
          .onClick(() => this.setView(format))
      );
    });
    menu.addSeparator();
    return includeArchive ? this.addArchiveMenuItem(menu) : menu;
  }

  setBoard(board: Board, shouldSave: boolean = true) {
    const stateManager = this.plugin.stateManagers.get(this.file);
    stateManager.setState(board, shouldSave);
  }

  getBoard(): Board {
    const stateManager = this.plugin.stateManagers.get(this.file);
    return stateManager.state;
  }

  getViewType() {
    return kanbanViewType;
  }

  getIcon() {
    return kanbanIcon;
  }

  getDisplayText() {
    return this.file?.basename || 'Kanban';
  }

  getWindow() {
    return getParentWindow(this.containerEl) as Window & typeof globalThis;
  }

  async loadFile(file: TFile) {
    // 重开当前文件时核心可能跳过 setViewData，保留现有注册。
    // Core can skip setViewData when reopening the same file; keep its registration.
    if (this.file !== file) {
      this.setArchiveView(false);
      this.plugin.removeView(this);
    }
    // @ts-expect-error -- TextFileView.loadFile is internal to Obsidian.
    return (super.loadFile as (f: TFile) => Promise<void>)(file);
  }

  async onLoadFile(file: TFile) {
    try {
      return await super.onLoadFile(file);
    } catch (e) {
      const stateManager = this.plugin.stateManagers.get(this.file);
      stateManager?.setError(e instanceof Error ? e : new Error(String(e)));
      throw e;
    }
  }

  onload() {
    super.onload();
    if (Platform.isMobile) {
      this.containerEl.setCssProps({
        '--mobile-navbar-height': (this.app as typeof this.app & {mobileNavbar:{containerEl: HTMLElement}}).mobileNavbar.containerEl.clientHeight + 'px',
      });
    }

    this.register(
      this.containerEl.onWindowMigrated(() => {
        this.plugin.removeView(this);
        this.plugin.addView(this, this.data, this.isPrimary);
      })
    );
  }

  onunload(): void {
    hideViewMenu(this);
    this.previewGeneration += 1;
    this.previewQueue.clear();
    this.clearPreviewCache();
    super.onunload();
    this.emitter.emit('queueEmpty');

    // Remove draggables from render, as the DOM has already detached
    this.plugin.removeView(this);
    this.emitter.removeAllListeners();
    this.activeEditor = null;
  }

  handleRename(newPath: string, oldPath: string) {
    if (this.file.path === newPath) {
      this.plugin.handleViewFileRename(this, oldPath);
    }
  }

  requestSaveToDisk(data: string) {
    if (this.data !== data && this.isPrimary) {
      this.data = data;
      this.requestSave();
    } else {
      this.data = data;
    }
  }

  getViewData() {
    // In theory, we could unparse the board here.  In practice, the board can be
    // in an error state, so we return the last good data here.  (In addition,
    // unparsing is slow, and getViewData() can be called more often than the
    // data actually changes.)
    return this.data;
  }

  setViewData(data: string, clear?: boolean) {
    if (!hasFrontmatterKeyRaw(data)) {
      this.plugin.kanbanFileModes[this.leaf.id || this.file.path] = 'markdown';
      this.plugin.removeView(this);
      void this.plugin.setMarkdownView(this.leaf, false);

      return;
    }

    if (clear) {
      this.activeEditor = null;
      this.previewGeneration += 1;
      this.previewQueue.clear();
      this.clearPreviewCache();
      this.emitter.emit('queueEmpty');
    }

    this.plugin.addView(this, data, !clear && this.isPrimary);
  }

  async setState(state: {kanbanViewState?: KanbanViewSettings}, result: ViewStateResult): Promise<void> {
    this.viewSettings = { ...state.kanbanViewState };
    await super.setState(state, result);
  }

  getState() {
    const state = super.getState() as {file?: string; kanbanViewState?: KanbanViewSettings};
    state.kanbanViewState = { ...this.viewSettings };
    return state;
  }

  setViewState<K extends keyof KanbanViewSettings>(
    key: K,
    val?: KanbanViewSettings[K],
    globalUpdater?: (old: KanbanViewSettings[K]) => KanbanViewSettings[K]
  ) {
    if (globalUpdater) {
      const stateManager = this.plugin.getStateManager(this.file);
      stateManager.viewSet.forEach((view) => {
        view.viewSettings[key] = globalUpdater(view.viewSettings[key]);
      });
    } else if (val) {
      this.viewSettings[key] = val;
    }

    this.app.workspace.requestSaveLayout();
  }

  populateViewState(settings: KanbanSettings) {
    this.viewSettings['kanban-plugin'] ??= settings['kanban-plugin'] || 'board';
    this.viewSettings['list-collapse'] ??= settings['list-collapse'] || [];
  }

  getViewState<K extends keyof KanbanViewSettings>(key: K) {
    const stateManager = this.plugin.stateManagers.get(this.file);
    const settingVal = stateManager.getSetting(key);
    return this.viewSettings[key] ?? settingVal;
  }

  useViewState<K extends keyof KanbanViewSettings>(key: K) {
    const stateManager = this.plugin.stateManagers.get(this.file);
    const settingVal = stateManager.useSetting(key);
    return this.viewSettings[key] ?? settingVal;
  }

  getPortal() {
    const stateManager = this.plugin.stateManagers.get(this.file);
    return <Kanban stateManager={stateManager} view={this} />;
  }

  getBoardSettings() {
    const stateManager = this.plugin.stateManagers.get(this.file);
    const board = stateManager.state;

    new SettingsModal(
      this,
      {
        onSettingsChange: (settings) => {
          const updatedBoard = update(board, {
            data: {
              settings: {
                $set: settings,
              },
            },
          });

          // Save to disk, compute text of new board
          stateManager.setState(updatedBoard);
        },
      },
      board.data.settings
    ).open();
  }

  openAsMarkdown() {
    this.plugin.kanbanFileModes[
      (this.leaf as WorkspaceLeaf & { id?: string }).id || this.file.path
    ] = 'markdown';
    void void void this.plugin.setMarkdownView(this.leaf);
  }

  onPaneMenu(menu: Menu, source: string, callSuper: boolean = true) {
    if (source !== 'more-options') {
      super.onPaneMenu(menu, source);
      return;
    }
    // Add a menu item to force the board to markdown view
    menu
      .addItem((item) => {
        item
          .setTitle(t('Open as markdown'))
          .setIcon('lucide-file-text')
          .setSection('pane')
          .onClick(() => {
            this.plugin.kanbanFileModes[this.leaf.id || this.file.path] = 'markdown';
            void this.plugin.setMarkdownView(this.leaf);
          });
      })
      .addItem((item) => {
        item
          .setTitle(t('Open board settings'))
          .setIcon('lucide-settings')
          .setSection('pane')
          .onClick(() => {
            this.getBoardSettings();
          });
      })
      .addItem((item) => {
        item
          .setTitle(t('Archive completed cards'))
          .setIcon('lucide-archive')
          .setSection('pane')
          .onClick(() => {
            const stateManager = this.plugin.stateManagers.get(this.file);
            void stateManager.archiveCompletedCards();
          });
      });

    if (callSuper) {
      super.onPaneMenu(menu, source);
    }
  }

  clear() {
    /*
      Obsidian *only* calls this after unloading a file, before loading the next.
      Specifically, from onUnloadFile, which calls save(true), and then optionally
      calls clear, if and only if this.file is still non-empty.  That means that
      in this function, this.file is still the *old* file, so we should not do
      anything here that might try to use the file (including its path), so we
      should avoid doing anything that refreshes the display.  (Since that could
      use the file, and would also flash an empty pane during navigation, depending
      on how long the next file load takes.)

      Given all that, it makes more sense to clean up our state from onLoadFile, as
      following a clear there are only two possible states: a successful onLoadFile
      updates our full state via setViewData(), or else it aborts with an error
      first.  So as long as setViewData() and the error handler for onLoadFile()
      fully reset the state (to a valid load state or a valid error state),
      there's nothing to do in this method.  (We can't omit it, since it's
      abstract.)
    */
  }
}
