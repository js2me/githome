import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  categories,
  type EmailChange,
  type EmailReport,
  type EmailScope,
  type EventName,
  type EventPatch,
  eventsByCategory,
  type Inheritance,
  isLevel,
  type Level,
} from '@/shared/api/gitlab/endpoints/projects/notification-settings/contracts';
import {
  readEmailSettings,
  resolveInheritance,
} from '@/shared/api/gitlab/endpoints/projects/notification-settings/read';
import { saveEmailSettings } from '@/shared/api/gitlab/endpoints/projects/notification-settings/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';

interface Props {
  scope: EmailScope;
  onClose: () => void;
}
function problem(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('gitlabEmail.'))
    return error.key;
  return 'gitlabEmail.failed';
}
export class GitLabEmailVM extends WorkspaceVM<Props> {
  readonly scope = this.payload.scope;
  @observableRef accessor report: EmailReport | undefined;
  @observableRef accessor inheritance: Inheritance | undefined;
  @observableRef accessor events: EventPatch = {};
  @observable accessor level: Level = 'global';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor feedback = false;
  @observable accessor error: MessageKey | undefined;
  private inherited?: AbortController;

  protected override willMount() {
    this.unmountSignal.addEventListener(
      'abort',
      () => this.inherited?.abort(),
      { once: true },
    );
    void this.refresh();
  }
  get current() {
    const { connection } = this.scope;
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.gitToken === connection.gitToken &&
      active.credentialsRevision === connection.credentialsRevision
    );
  }
  get online() {
    return isOnline();
  }
  get editable() {
    return (
      !!this.report &&
      this.current &&
      this.online &&
      !this.writing &&
      !this.loading &&
      !this.blocked
    );
  }
  get blocked() {
    return (
      this.error === 'gitlabEmail.denied' ||
      this.error === 'gitlabEmail.uncertain' ||
      this.error === 'gitlabEmail.changed'
    );
  }
  get hasEventEdits() {
    return Object.keys(this.events).length > 0;
  }
  get dirty() {
    return (
      !!this.report &&
      (this.level !== this.report.preferences.level || this.hasEventEdits)
    );
  }
  get custom() {
    return this.level === 'custom';
  }
  get activating() {
    return this.custom && this.report?.preferences.level !== 'custom';
  }
  get groups() {
    const saved = this.report?.preferences.events;
    if (!saved) return [];
    return categories
      .map((key) => ({
        key,
        names: eventsByCategory[key].filter((name) =>
          Object.hasOwn(saved, name),
        ),
      }))
      .filter((group) => group.names.length);
  }
  selection(key: EventName): string {
    return String(
      this.events[key] ?? this.report?.preferences.events[key] ?? '',
    );
  }
  private async inherit() {
    this.inherited?.abort();
    this.inheritance = undefined;
    const report = this.report;
    if (!report || this.level !== 'global') return;
    const controller = new AbortController();
    this.inherited = controller;
    const result = await resolveInheritance(
      this.scope,
      report,
      controller.signal,
    ).catch(() => ({ kind: 'unknown' }) as const);
    if (this.current && this.report === report && !controller.signal.aborted)
      runInAction(() => {
        this.inheritance = result;
      });
  }
  private clearFeedback() {
    this.feedback = false;
    if (!this.blocked) this.error = undefined;
  }
  @actionBound selectLevel(value: string) {
    if (
      !this.editable ||
      this.hasEventEdits ||
      !isLevel(value) ||
      this.level === value
    )
      return;
    this.level = value;
    this.clearFeedback();
    void this.inherit();
  }
  @actionBound selectEvent(key: EventName, value: string) {
    const current = this.report?.preferences.events[key];
    if (
      !this.editable ||
      !this.custom ||
      this.activating ||
      current === undefined
    )
      return;
    if (
      value !== 'true' &&
      value !== 'false' &&
      !(value === '' && current === null)
    )
      return;
    const next = { ...this.events };
    if (!value || String(current) === value) delete next[key];
    else next[key] = value === 'true';
    this.events = next;
    this.clearFeedback();
  }
  @actionBound resetEvents() {
    if (this.writing) return;
    this.events = {};
    this.clearFeedback();
  }
  private apply(report: EmailReport) {
    this.report = report;
    this.level = report.preferences.level;
    this.events = {};
    void this.inherit();
  }
  @actionBound async refresh() {
    if (!this.current || !this.online || this.loading || this.writing) return;
    this.inherited?.abort();
    this.report = undefined;
    this.events = {};
    this.loading = true;
    this.feedback = false;
    this.error = undefined;
    try {
      const report = await readEmailSettings(this.scope, this.unmountSignal);
      if (this.current) runInAction(() => this.apply(report));
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  @actionBound async save() {
    if (!this.editable || !this.dirty || !this.report) return;
    const change: EmailChange = this.hasEventEdits
      ? { events: { ...this.events } }
      : { level: this.level };
    this.clearFeedback();
    this.writing = true;
    try {
      const saved = await saveEmailSettings(
        this.scope,
        this.report,
        change,
        this.unmountSignal,
        () => this.current && this.online,
      );
      if (this.current)
        runInAction(() => {
          this.apply(saved);
          this.feedback = true;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
