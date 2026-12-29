import {
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '@/shared/api/gitlab/client';
import { fetchPaginatedItems } from '@/shared/api/gitlab/fetch-paginated-items';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export interface ScheduleFields {
  description: string;
  ref: string;
  cron: string;
  cron_timezone: string;
  active: boolean;
}
export interface Schedule extends ScheduleFields {
  id: number;
  next_run_at?: string | null;
  owner?: { username: string };
}
export type ScheduleChange =
  | { kind: 'save'; id?: number; fields: ScheduleFields }
  | { kind: 'play' | 'delete' | 'take_ownership'; id: number };

export class SchedulesApi {
  private readonly path: string;
  constructor(
    private readonly connection: GitLabConnection,
    projectId: number,
    private readonly signal: AbortSignal,
  ) {
    this.path = `/projects/${projectId}/pipeline_schedules`;
  }

  list() {
    return fetchPaginatedItems<Schedule>(
      this.connection,
      this.path,
      {},
      this.signal,
      undefined,
      'no-store',
    );
  }
  async change(change: ScheduleChange) {
    const { connection, path, signal } = this;
    if (change.kind === 'save' && change.id === undefined) {
      await gitlabPost(connection, path, change.fields, signal);
      return;
    }
    if (!change.id || !Number.isSafeInteger(change.id) || change.id < 1)
      throw new RangeError('pipeline_schedule_id');
    const target = `${path}/${change.id}`;
    switch (change.kind) {
      case 'save':
        await gitlabPut(connection, target, change.fields, signal);
        break;
      case 'delete':
        await gitlabDelete(connection, target, signal);
        break;
      default:
        await gitlabPost(connection, `${target}/${change.kind}`, {}, signal);
    }
  }
}
