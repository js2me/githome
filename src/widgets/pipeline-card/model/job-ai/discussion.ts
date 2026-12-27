import { actionBound, computed, observable } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import type { JobLogVM } from '../job-log';
import { createJobAiTarget } from './target';
import { jobLogThreads } from './threads';

export class JobLogDiscussion {
  @observable private accessor openedScope: string | undefined;
  readonly dialog = createRef<HTMLDialogElement>({
    onSet: (dialog) => dialog.showModal(),
  });

  constructor(private readonly log: JobLogVM) {}

  @computed private get session() {
    const { aiJob, source } = this.log.payload;
    const connection = this.log.globals.stores.settings.activeConnection;
    if (!aiJob || source || !connection) return undefined;
    const target = createJobAiTarget(connection, aiJob, this.log.text);
    if (!target) return undefined;
    const { job, pipelineId, attemptIds = [] } = aiJob;
    const repository = [connection.id, target.snapshot.repositoryUrl];
    // Match the attempt picker: retries share a name, stage and kind.
    const scope = JSON.stringify([
      ...repository,
      pipelineId,
      job.stage,
      job.name,
      job.kind ?? 'build',
    ]);
    const legacyKeys = [...new Set([...attemptIds, job.id])]
      .sort((a, b) => a - b)
      .map((id) => `pipeline-job:${JSON.stringify([...repository, id])}`);
    return { scope, target, legacyKeys };
  }

  get thread() {
    const api = globalThis.window?.githomeAi;
    const { session } = this;
    return api && session ? jobLogThreads(api).get(session.scope) : undefined;
  }

  get open() {
    return (
      this.openedScope !== undefined && this.openedScope === this.session?.scope
    );
  }

  get canOpen() {
    const api = globalThis.window?.githomeAi;
    const { session } = this;
    return Boolean(
      this.thread ||
        this.hasLog ||
        (api &&
          session &&
          jobLogThreads(api).hasHistory(session.scope, session.legacyKeys)),
    );
  }

  get hasLog() {
    return Boolean(this.session?.target.jobLog?.text.trim());
  }

  get available() {
    return Boolean(
      globalThis.window?.githomeAi && codexEnabledKey.value && this.session,
    );
  }

  @actionBound
  show() {
    const api = globalThis.window?.githomeAi;
    const { session } = this;
    if (!api || !session || !this.available || !this.canOpen) return;
    jobLogThreads(api).ensure(
      session.scope,
      session.target.snapshot,
      session.legacyKeys,
    );
    this.openedScope = session.scope;
  }

  close = () => this.dialog.current?.close();

  @actionBound
  onClose() {
    this.openedScope = undefined;
  }

  submit = () => {
    const target = this.session?.target;
    if (target?.jobLog?.text.trim() && this.open && this.available)
      return this.thread?.submit(() => target, { task: 'discuss' });
  };
}
