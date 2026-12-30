import { createSignal, createUniqueId, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { Tag, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { ProjectTopics } from '../../ui';

export function TopicFilter(props: {
  connection: GitLabConnection;
  topics: string[];
  apply: (topics: string[]) => void;
}) {
  const [open, setOpen] = createSignal(false);
  const id = createUniqueId();
  const close = () => setOpen(false);
  return (
    <>
      <button
        class="gh-btn gh-btn-sm gh-btn-quiet -me-1 shrink-0"
        type="button"
        data-topic-filter
        title={t('projectTopics.filter')}
        aria-label={t('projectTopics.filter')}
        aria-haspopup="dialog"
        aria-expanded={open()}
        onClick={() => setOpen(true)}
      >
        <Tag className="size-4" aria-hidden="true" />
        {props.topics.length || ''}
      </button>
      <Show when={open()}>
        <Portal>
          <GlassDialog
            className="gh-dialog w-[30rem] overflow-hidden text-sm open:flex open:flex-col"
            data-topic-dialog
            aria-labelledby={id}
            ref={(dialog) => dialog?.showModal()}
            onClose={close}
            onCancel={(event) => {
              event.preventDefault();
              close();
            }}
          >
            <header class="gh-dialog-head">
              <h2 id={id} class="gh-dialog-title">
                {t('projectTopics.filter')}
              </h2>
              <button
                type="button"
                class="gh-btn gh-btn-icon gh-btn-quiet"
                aria-label={t('common.close')}
                onClick={close}
              >
                <Xmark aria-hidden="true" />
              </button>
            </header>
            <ProjectTopics
              connection={props.connection}
              initial={props.topics}
              cancel={close}
              apply={(topics) => {
                props.apply(topics);
                close();
              }}
            />
          </GlassDialog>
        </Portal>
      </Show>
    </>
  );
}
