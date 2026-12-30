import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { blockHistoryWhile, type Transition } from 'mobx-location-history';
import { createRef } from 'yummies/mobx';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { createConnectionProfileQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { scheduleAccess } from './access';
import { type Schedule, type ScheduleChange, SchedulesApi } from './api';
import { filterSchedules } from './presentation';

export class SchedulesVM extends WorkspaceVM<{
  connection: GitLabConnection;
  project: GitLabProjectDC;
  refresh: () => void;
}> {
  readonly dialog = createRef<HTMLDialogElement>();
  private initial = '';
  readonly form = createRef<HTMLFormElement>({
    onSet: (form) => {
      this.initial = JSON.stringify([...new FormData(form)]);
    },
  });
  private readonly connection = this.payload.connection;
  private readonly projectId = this.payload.project.id;
  private readonly profile = createConnectionProfileQuery(
    () => this.connection,
    this.unmountSignal,
  );
  private readonly api = new SchedulesApi(
    this.connection,
    this.projectId,
    this.unmountSignal,
  );
  @observableRef accessor schedules: Schedule[] = [];
  @observableRef accessor editing: Schedule | 'new' | null = null;
  @observableRef accessor pending: Exclude<
    ScheduleChange,
    { kind: 'save' }
  > | null = null;
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor success = false;
  @observable accessor filter = '';
  @observableRef accessor discard: 'form' | 'dialog' | Transition | null = null;
  @observable private accessor dirty = false;
  @observable accessor writing = false;
  @observable accessor stale = false;

  protected willMount() {
    // The schedules dialog stays mounted between visits. Keep one reaction
    // for its lifetime and release the history block whenever editing ends.
    blockHistoryWhile(() => this.dirty || this.writing, {
      history: this.globals.history,
      signal: this.unmountSignal,
      blocker: this.requestNavigation,
    });
  }
  @actionBound private requestNavigation(transition: Transition) {
    if (this.writing || this.discard) return;
    this.discard = transition;
  }

  access(item?: Schedule) {
    return scheduleAccess(this.payload.project, this.profile.data, item);
  }

  private current() {
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      this.projectId === this.payload.project.id &&
      active?.id === this.connection.id &&
      active.gitlabUrl === this.connection.gitlabUrl &&
      active.credentialsRevision === this.connection.credentialsRevision
    );
  }

  get visible() {
    return filterSchedules(this.schedules, this.filter);
  }

  @actionBound open() {
    this.reset();
    this.filter = '';
    this.dialog.current?.showModal();
    void this.execute();
  }
  @actionBound reset() {
    this.discard = null;
    this.dirty = false;
    this.editing = null;
    this.pending = null;
    this.error = this.stale ? t('schedule.changed') : '';
    this.success = false;
  }
  @actionBound checkDraft() {
    if (this.writing) return;
    const form = this.form.current;
    this.dirty =
      !!form && this.initial !== JSON.stringify([...new FormData(form)]);
  }
  @actionBound dismiss(target: 'form' | 'dialog') {
    if (this.writing || this.discard) return;
    this.checkDraft();
    if (this.dirty) {
      this.discard = target;
      return;
    }
    if (target === 'form') this.reset();
    else this.dialog.current?.close();
  }
  @actionBound discardChanges() {
    const target = this.discard;
    if (this.writing || !target) return;
    if (target !== 'form') this.dialog.current?.close();
    this.reset();
    if (typeof target !== 'string')
      queueMicrotask(() => {
        if (!this.unmountSignal.aborted && !this.dialog.current?.open)
          target.retry();
      });
  }
  @actionBound save(data: FormData) {
    if (!this.editing || this.busy || this.stale) return;
    const text = (key: string) => String(data.get(key) ?? '').trim();
    if (!['description', 'ref', 'cron', 'timezone'].every(text)) {
      this.error = t('schedule.invalid');
      return;
    }
    void this.execute({
      kind: 'save',
      id: this.editing === 'new' ? undefined : this.editing.id,
      fields: {
        description: text('description'),
        ref: text('ref'),
        cron: text('cron'),
        cron_timezone: text('timezone'),
        active: data.has('active'),
      },
    });
  }
  @actionBound async execute(change?: ScheduleChange) {
    if (this.busy || !this.current()) return;
    if (!change) {
      this.stale = false;
      this.schedules = [];
    }
    this.writing = !!change;
    this.busy = true;
    this.success = false;
    this.error = '';
    this.pending = null;
    try {
      if (change) {
        const original =
          change.kind === 'save'
            ? this.editing === 'new'
              ? undefined
              : (this.editing ?? undefined)
            : this.schedules.find((item) => item.id === change.id);
        await this.api.change(
          change,
          original,
          () =>
            this.current() && !this.stale && this.access(original)[change.kind],
        );
        this.unmountSignal.throwIfAborted();
        runInAction(() => {
          this.dirty = false;
          this.writing = false;
          this.editing = null;
          this.success = true;
          this.schedules = [];
          if (change.kind === 'save') this.filter = '';
        });
        if (change.kind === 'play') this.payload.refresh();
      }
      const items = await this.api.list();
      this.unmountSignal.throwIfAborted();
      runInAction(() => {
        this.schedules = items;
      });
    } catch (error) {
      runInAction(() => {
        if (
          error instanceof LocalizedError &&
          error.key === 'schedule.changed'
        ) {
          this.stale = true;
          this.schedules = [];
        }
        this.error =
          error instanceof Error
            ? error.message
            : t('common.couldNotCompleteTheAction');
      });
    } finally {
      runInAction(() => {
        this.busy = false;
        this.writing = false;
      });
    }
  }
}
