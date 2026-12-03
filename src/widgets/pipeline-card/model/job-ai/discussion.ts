import { actionBound, computed, observable, observableRef } from 'mobx';
import { createRef } from 'yummies/mobx';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import { t } from '@/shared/lib/i18n';
import { AiDiscussionThread } from '@/shared/ui/git-diff/ai/model/thread';
import type { JobLogVM } from '../job-log';
import { createJobAiTarget } from './target';

export class JobLogDiscussion {
  @observableRef accessor thread: AiDiscussionThread | undefined;
  @observable accessor open = false;
  readonly dialog = createRef<HTMLDialogElement>({
    onSet: (dialog) => dialog.showModal(),
  });

  constructor(private readonly log: JobLogVM) {
    log.unmountSignal.addEventListener('abort', () => this.thread?.dispose(), {
      once: true,
    });
  }

  @computed private get target() {
    const { aiJob, source } = this.log.payload;
    const connection = this.log.globals.stores.settings.activeConnection;
    if (!aiJob || source || !connection) return undefined;
    return createJobAiTarget(connection, aiJob, this.log.text);
  }

  get available() {
    return Boolean(
      globalThis.window?.githomeAi && codexEnabledKey.value && this.target,
    );
  }

  @actionBound
  show() {
    const api = window.githomeAi;
    const target = this.target;
    if (!api || !codexEnabledKey.value || !target?.jobLog?.text.trim()) return;
    const { snapshot } = target;
    this.thread ??= new AiDiscussionThread(
      {
        id: String(this.log.payload.jobId),
        original: snapshot,
        latest: snapshot,
        history: { messages: [] },
        updatedAt: 0,
      },
      api,
      () => {},
      t('pipelines.aiSuggestedQuestion'),
    );
    this.open = true;
  }

  close = () => this.dialog.current?.close();

  @actionBound
  onClose() {
    this.thread?.cancel();
    this.open = false;
  }

  submit = () => {
    const target = this.target;
    if (target && this.open && this.available)
      void this.thread?.submit(() => target, { task: 'discuss' });
  };
}
