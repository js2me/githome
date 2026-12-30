import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRightArrowLeft,
  ArrowUpToLine,
  ChevronRight,
  CodeFork,
  FolderCode,
  FolderOpen,
  Folders,
  Layers,
  Minus,
  Plus,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { ProjectForks } from '../../../forks/ui';
import { type Choice, sectionFor } from '../../../model/sections';
import { ResourceVM } from '../../../model/vm';

const icons: Partial<Record<Choice, typeof Layers>> = {
  createProject: FolderCode,
  createGroup: Folders,
  importProject: ArrowUpToLine,
  importGroup: ArrowUpToLine,
  archive: FolderOpen,
  transfer: ArrowRightArrowLeft,
  delete: TrashBin,
  purge: TrashBin,
  fork: CodeFork,
  star: Plus,
  unstar: Minus,
};

export function ActionList() {
  const model = useViewModel(ResourceVM);
  const [forks, setForks] = createSignal(false);
  return (
    <Show
      when={model.choices.length}
      fallback={
        <p class="gh-hint" role="status">
          {t(
            model.access.deletionInProgress
              ? 'management.deleting'
              : model.access.parentDeletion
                ? 'management.parentDeletion'
                : model.access.selfDeletionScheduled !== undefined &&
                    model.access.selfDeletionScheduled !==
                      model.resource?.pending
                  ? 'management.changed'
                  : 'management.unavailable',
          )}
        </p>
      }
    >
      <h3 class="hidden font-semibold text-[15px] min-[681px]:block">
        {t(model.section === 'danger' ? 'management.danger' : 'common.actions')}
      </h3>
      <div class="resource-actions">
        <Show
          when={
            model.section === 'actions' &&
            model.resource?.kind === 'projects' &&
            model.resource
          }
        >
          {(project) => (
            <>
              <button
                type="button"
                class="resource-action"
                data-forks
                aria-haspopup="dialog"
                onClick={() => setForks(true)}
              >
                <CodeFork aria-hidden="true" />
                <span class="grid min-w-0 gap-1">
                  {t('forks.title')}
                  <span class="gh-hint">{t('forks.entry')}</span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="ms-auto text-fg-muted"
                />
              </button>
              <Show when={forks()}>
                <ProjectForks
                  connection={model.payload.connection}
                  id={project().id}
                  fullPath={project().fullPath}
                  onClose={() => setForks(false)}
                />
              </Show>
            </>
          )}
        </Show>
        <For
          each={model.choices.filter(
            (item) => sectionFor(item) === model.section,
          )}
        >
          {(action) => {
            const Icon = icons[action] ?? Layers;
            return (
              <button
                type="button"
                class="resource-action"
                data-action={action}
                onClick={() => model.select(action)}
              >
                <Icon aria-hidden="true" />
                <span class="grid min-w-0 gap-1">
                  {t(
                    action === 'createGroup'
                      ? 'management.createSubgroup'
                      : `management.${action}`,
                  )}
                  {action === 'purge' && (
                    <span class="gh-hint">{t('management.purgeHint')}</span>
                  )}
                  {action === 'delete' && (
                    <span class="gh-hint">
                      {t(
                        model.resource?.kind === 'groups'
                          ? 'management.warning'
                          : 'management.projectWarning',
                      )}
                    </span>
                  )}
                  {(action === 'archive' || action === 'transfer') && (
                    <span class="gh-hint">{t(`management.${action}Hint`)}</span>
                  )}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="ms-auto text-fg-muted"
                />
              </button>
            );
          }}
        </For>
      </div>
    </Show>
  );
}
