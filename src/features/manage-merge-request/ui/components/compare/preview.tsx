import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onCleanup,
  Show,
} from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowsRotateRight,
  ChevronRight,
  CodeCommits,
} from '@/shared/lib/solid/icons';
import {
  type PreviewResult,
  previewRefs,
  schedulePreview,
} from '../../../model/compare/preview';
import { ManageMergeRequestVM } from '../../../model/vm';
import { PreviewList } from './preview-list';
import './preview.css';

export function Preview(props: { source: string; target: string }) {
  const model = useViewModel(ManageMergeRequestVM);
  const id = createUniqueId();
  const [open, setOpen] = createSignal(false);
  const [revision, refresh] = createSignal(0);
  const [result, setResult] = createSignal<PreviewResult>();
  const data = () => {
    const value = result();
    return typeof value === 'object' ? value : undefined;
  };
  const refs = createMemo(() =>
    model.current
      ? previewRefs(
          model.project.id,
          model.targetId,
          props.source,
          props.target,
        )
      : undefined,
  );
  const loading = () => !!refs() && open() && !result();
  const retryLabel = () => t(data() ? 'issues.refresh' : 'common.retry');
  let trigger!: HTMLButtonElement;
  createEffect(() => {
    setResult(undefined);
    const query = refs();
    if (!open() || !query) return;
    revision();
    onCleanup(
      schedulePreview(
        model.connection,
        model.project.id,
        query,
        model.unmountSignal,
        setResult,
      ),
    );
  });
  return (
    <section
      class="mr-compare"
      aria-label={t('mrManage.previewChanges')}
      onKeyDown={(event) => {
        // Ctrl/⌘+Enter on a preview control must not trigger the outer form.
        if (event.key === 'Enter') event.stopPropagation();
        if (event.key === 'Escape' && open() && !event.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.focus();
        }
      }}
    >
      <div class="mr-compare-head">
        <button
          type="button"
          ref={trigger}
          class="mr-compare-toggle"
          aria-expanded={open()}
          aria-controls={id}
          onClick={() => setOpen(!open())}
        >
          <ChevronRight aria-hidden="true" />
          <CodeCommits aria-hidden="true" />
          {t('mrManage.previewChanges')}
        </button>
        <Show when={open() && refs()}>
          <button
            type="button"
            class="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
            title={retryLabel()}
            aria-label={retryLabel()}
            aria-disabled={loading()}
            onClick={() => {
              if (!loading()) refresh((n) => n + 1);
            }}
          >
            <ArrowsRotateRight aria-hidden="true" />
          </button>
        </Show>
      </div>
      <div id={id} hidden={!open()} aria-busy={loading()}>
        <Show when={open()}>
          <Show
            when={data()}
            keyed
            fallback={
              <p
                class="mr-compare-message"
                classList={{ 'gh-error': !!result() }}
                role={result() ? 'alert' : 'status'}
              >
                {t(
                  !refs()
                    ? 'mrManage.previewBranches'
                    : !result()
                      ? 'common.loading'
                      : result() === 'notFound'
                        ? 'mrManage.previewNotFound'
                        : 'review.couldNotLoadChanges',
                )}
              </p>
            }
          >
            {(comparison) => <PreviewList data={comparison} />}
          </Show>
        </Show>
      </div>
    </section>
  );
}
