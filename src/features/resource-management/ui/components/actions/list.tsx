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
  ShieldCheck,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { ProjectForks } from '../../../forks/ui';
import { actionLabel } from '../../../model/navigation/items';
import type { Navigate } from '../../../model/navigation/related';
import {
  type Choice,
  sectionFor,
  showDeployKeys,
  showPlanning,
  showPushRules,
  showWebhooks,
} from '../../../model/sections';
import { ResourceVM } from '../../../model/vm';
import { PushRules } from '../../../push-rules/ui';
import { DeployKeysAction } from './keys';
import { PlanningActions } from './planning';
import { WebhookAction } from './webhooks';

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

export function ActionList(props: { navigate: Navigate }) {
  const model = useViewModel(ResourceVM);
  const [forks, setForks] = createSignal(false);
  const [push, setPush] = createSignal(false);
  const canBrowsePlanning = () =>
    model.section === 'actions' && showPlanning(model.resource, model.access);
  const canManagePush = () =>
    model.section === 'actions' && showPushRules(model.resource, model.access);
  const canManageKeys = () =>
    model.section === 'actions' && showDeployKeys(model.resource, model.access);
  const canManageWebhooks = () =>
    model.section === 'actions' && showWebhooks(model.resource, model.access);
  return (
    <Show
      when={
        model.choices.length ||
        canManagePush() ||
        canManageKeys() ||
        canBrowsePlanning() ||
        canManageWebhooks()
      }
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
        <Show when={canBrowsePlanning()}>
          <PlanningActions navigate={props.navigate} />
        </Show>
        <Show when={canManagePush() && model.resource} keyed>
          {(resource) => (
            <>
              <button
                type="button"
                class="resource-action"
                data-push-rules
                aria-haspopup="dialog"
                onClick={() => setPush(true)}
              >
                <ShieldCheck aria-hidden="true" />
                <span class="grid min-w-0 gap-1">
                  {t('pushRules.title')}
                  <span class="gh-hint">
                    {t(
                      resource.kind === 'groups'
                        ? 'pushRules.groupEntry'
                        : 'pushRules.entry',
                    )}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="ms-auto text-fg-muted"
                />
              </button>
              <Show when={push()}>
                <PushRules
                  connection={model.payload.connection}
                  id={resource.id}
                  fullPath={resource.fullPath}
                  kind={resource.kind}
                  onClose={() => setPush(false)}
                />
              </Show>
            </>
          )}
        </Show>
        <Show when={canManageKeys()}>
          <DeployKeysAction />
        </Show>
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
        <Show when={canManageWebhooks()}>
          <WebhookAction />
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
                  {actionLabel(action)}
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
