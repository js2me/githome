import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import {
  type CodeColorMode,
  type CodeFontSize,
  codeFontSizeKey,
  codeSyntaxThemeSettings,
  getCodeSyntaxTheme,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import type { MessageKey } from '@/shared/lib/i18n';
import {
  reviewSyncEnabled,
  setReviewSync,
} from '@/shared/lib/reviewed-files/gitlab/privacy';
import {
  isReviewMessageEmoji,
  reviewMessageEmojiKey,
  reviewMessageTextKey,
} from '@/shared/lib/reviewed-files/message-settings';
import { Display, Moon, Sun } from '@/shared/lib/solid/icons';
import {
  appStorage,
  collapseRoutineDiscussionEventsKey,
  hideResolvedDiscussionThreadsKey,
  resolveOwnThreadsOnApprovalKey,
  reviewOneFileKey,
} from '@/shared/lib/storage';
import type { SystemLinksState } from '@/shared/lib/system-links/types';
import type { ThemePreference } from '@/shared/lib/theme/theme-manager';
import {
  getCodeFont,
  setCodeFont,
} from '@/shared/lib/typography/model/code-font';
import type { Globals } from '@/shared/model/globals';
import { isMobileWorkbench } from '@/shared/ui/workbench/model/mobile-layout';
import { AppUpdates } from './app-updates';
import { AgentProxySettings } from './integrations/agent-proxy-settings';
import { CloneDirectorySettings } from './integrations/clone-directory-settings';
import { CodexCliSettings } from './integrations/codex-cli-settings';

type SidebarSide = 'left' | 'right';

const mobileSidebarSideKey = appStorage.key<SidebarSide>(
  'mobile-sidebar-side',
  'right',
);

export type SettingsSection =
  | 'appearance'
  | 'code'
  | 'review'
  | 'notifications'
  | 'accounts'
  | 'localCopies'
  | 'integrations'
  | 'updates';

export class AppSettings {
  readonly dialog = createRef<HTMLDialogElement>();
  @observable accessor section: SettingsSection = 'appearance';

  @observable accessor showing = false;

  @actionBound
  show() {
    this.dialog.current?.showModal();
    this.showing = !!this.dialog.current?.open;
  }

  @actionBound
  close() {
    this.dialog.current?.close();
  }

  @actionBound
  handleClose() {
    this.showing = false;
    this.agentProxy.close();
  }

  @actionBound
  setSection(section: SettingsSection) {
    if (this.section === 'integrations' && section !== this.section)
      this.agentProxy.close();
    this.section = section;
    if (section === 'localCopies') void this.cloneDirectory.load();
    if (section === 'integrations') {
      void this.codex.check();
      void this.codex.workspaceCleanup.load();
      void this.agentProxy.load();
    }
  }

  private readonly desktopLinks = window.githomeDesktop?.systemLinks;
  @observableRef accessor systemLinks: SystemLinksState | undefined;
  @observable accessor systemLinksBusy = false;
  @observable accessor systemLinksError = false;

  private get gitlabUrls() {
    return this.globals.stores.settings.connections.map(
      ({ gitlabUrl }) => gitlabUrl,
    );
  }

  @computed
  get hasGitlabConnections() {
    return this.globals.stores.settings.connections.length > 0;
  }

  connectSystemLinks(signal: AbortSignal) {
    const desktop = this.desktopLinks;
    if (!desktop) return;
    const dispose = reaction(
      () => this.gitlabUrls,
      (urls) => void desktop.syncGitlabs(urls).catch(() => undefined),
      { fireImmediately: true },
    );
    signal.addEventListener('abort', dispose, { once: true });
  }

  @actionBound
  async refreshSystemLinks() {
    if (!this.desktopLinks || this.systemLinksBusy) return;
    try {
      const state = await this.desktopLinks.getState();
      if (!this.systemLinksBusy)
        runInAction(() => {
          this.systemLinks = state;
        });
    } catch {
      runInAction(() => {
        this.systemLinksError = true;
      });
    }
  }

  @actionBound
  async toggleSystemLinks() {
    if (
      !this.desktopLinks ||
      !this.systemLinks?.available ||
      this.systemLinksBusy
    )
      return;
    const enabled = !this.systemLinks.enabled;
    this.systemLinksBusy = true;
    this.systemLinksError = false;
    try {
      if (enabled) await this.desktopLinks.syncGitlabs(this.gitlabUrls);
      const state = await this.desktopLinks.setEnabled(enabled);
      runInAction(() => {
        this.systemLinks = state;
      });
    } catch {
      runInAction(() => {
        this.systemLinksError = true;
      });
    } finally {
      runInAction(() => {
        this.systemLinksBusy = false;
      });
    }
    if (this.systemLinksError) await this.refreshSystemLinks();
  }

  readonly updates = new AppUpdates();
  readonly codex = new CodexCliSettings();
  readonly agentProxy: AgentProxySettings;
  readonly cloneDirectory = new CloneDirectorySettings();
  readonly themeOptions: {
    id: ThemePreference;
    labelKey: MessageKey;
    Icon: typeof Sun;
  }[] = [
    { id: 'light', labelKey: 'settings.light', Icon: Sun },
    { id: 'system', labelKey: 'settings.system', Icon: Display },
    { id: 'dark', labelKey: 'settings.dark', Icon: Moon },
  ];

  constructor(private readonly globals: Globals) {
    this.agentProxy = new AgentProxySettings(globals.stores.settings);
  }

  @computed
  get activeTheme() {
    return this.globals.stores.theme.preference;
  }

  @actionBound
  setThemePreference(id: ThemePreference) {
    this.globals.stores.theme.setPreference(id);
  }

  @computed
  get mobileSidebarSide(): SidebarSide | undefined {
    if (!isMobileWorkbench()) return undefined;
    return mobileSidebarSideKey.value === 'left' ? 'left' : 'right';
  }

  @actionBound
  setMobileSidebarSide(side: SidebarSide) {
    mobileSidebarSideKey.value = side;
  }

  @computed
  get codeFont() {
    return getCodeFont().id;
  }

  @actionBound
  setCodeFont(id: string) {
    setCodeFont(id);
  }

  @computed
  get codeFontSize() {
    return codeFontSizeKey.value;
  }

  @computed
  get wrapSourceCode() {
    return wrapSourceCodeKey.value;
  }

  @actionBound
  setCodeFontSize(size: CodeFontSize) {
    codeFontSizeKey.value = size;
  }

  @actionBound
  setWrapSourceCode(wrap: boolean) {
    wrapSourceCodeKey.value = wrap;
  }

  @computed get reviewOneFile() {
    return reviewOneFileKey.value === true;
  }

  @actionBound setReviewOneFile(enabled: boolean) {
    reviewOneFileKey.value = enabled;
  }

  @computed
  get resolveOwnThreadsOnApproval() {
    return resolveOwnThreadsOnApprovalKey.value;
  }

  @actionBound
  setResolveOwnThreadsOnApproval(enabled: boolean) {
    resolveOwnThreadsOnApprovalKey.value = enabled;
  }

  @computed
  get collapseRoutineDiscussionEvents() {
    return collapseRoutineDiscussionEventsKey.value;
  }

  @actionBound
  setCollapseRoutineDiscussionEvents(enabled: boolean) {
    collapseRoutineDiscussionEventsKey.value = enabled;
  }

  @computed
  get hideResolvedDiscussionThreads() {
    return hideResolvedDiscussionThreadsKey.value;
  }

  @actionBound
  setHideResolvedDiscussionThreads(enabled: boolean) {
    hideResolvedDiscussionThreadsKey.value = enabled;
  }

  @computed
  get reviewMessageEmoji() {
    return reviewMessageEmojiKey.value;
  }

  @computed get reviewAccount() {
    const settings = this.globals.stores.settings;
    const active = settings.activeConnection;
    if (!active) return undefined;
    return settings.connectionOptions.find((item) => item.id === active.id)
      ?.label;
  }

  @computed get reviewSync() {
    const connection = this.globals.stores.settings.activeConnection;
    return !!connection && reviewSyncEnabled(connection);
  }

  @observable private accessor syncErrorFor: string | undefined;

  @computed get reviewSyncError() {
    return Boolean(
      this.syncErrorFor &&
        this.syncErrorFor === this.globals.stores.settings.activeConnection?.id,
    );
  }

  @actionBound setReviewSync(enabled: boolean) {
    const connection = this.globals.stores.settings.activeConnection;
    if (connection)
      this.syncErrorFor = setReviewSync(connection, enabled)
        ? undefined
        : connection.id;
    return this.reviewSync;
  }

  @actionBound
  setReviewMessageEmoji(emoji: string) {
    if (isReviewMessageEmoji(emoji)) reviewMessageEmojiKey.value = emoji;
  }

  @computed
  get reviewMessageText() {
    return reviewMessageTextKey.value;
  }

  @actionBound
  setReviewMessageText(text: string) {
    reviewMessageTextKey.value = text;
  }

  getCodeSyntaxTheme(mode: CodeColorMode) {
    return getCodeSyntaxTheme(mode);
  }

  @actionBound
  setCodeSyntaxTheme(mode: CodeColorMode, value: string) {
    const { key, options } = codeSyntaxThemeSettings[mode];
    if (options.some(({ id }) => id === value)) key.value = value;
  }
}
