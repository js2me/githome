import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { type Schedule, type ScheduleChange, SchedulesApi } from './api';

export class SchedulesVM extends WorkspaceVM<{
  connection: GitLabConnection;
  projectId: number;
  defaultBranch: string;
  refresh: () => void;
}> {
  readonly dialog = createRef<HTMLDialogElement>();
  private readonly api = new SchedulesApi(
    this.payload.connection,
    this.payload.projectId,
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

  @actionBound open() {
    this.dialog.current?.showModal();
    void this.execute();
  }
  @actionBound reset() {
    this.editing = null;
    this.pending = null;
    this.error = '';
    this.success = false;
  }
  @actionBound save(data: FormData) {
    if (!this.editing) return;
    const text = (key: string) => String(data.get(key) ?? '').trim();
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
    if (this.busy) return;
    this.busy = true;
    this.success = false;
    this.error = '';
    this.pending = null;
    try {
      if (change) {
        await this.api.change(change);
        this.unmountSignal.throwIfAborted();
        runInAction(() => {
          this.editing = null;
          this.success = true;
          this.schedules = [];
        });
        if (change.kind === 'play') this.payload.refresh();
      }
      const items = await this.api.list();
      runInAction(() => {
        this.schedules = items;
      });
    } catch (error) {
      runInAction(() => {
        this.error =
          error instanceof Error
            ? error.message
            : t('common.couldNotCompleteTheAction');
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
