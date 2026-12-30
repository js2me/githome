import { useViewModel, withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, Show } from 'solid-js';
import { createRef } from 'yummies/mobx';
import { PatchFeedback } from '@/features/download-patch/ui';
import { CloneMergeRequestVM } from '@/features/local-cloning/model/vm';
import { ApprovalRules } from '@/features/manage-merge-request/approval-rules/ui';
import { requestPermissions } from '@/features/manage-merge-request/model/composer/permissions';
import {
  actionLabels,
  type ManagementAction,
} from '@/features/manage-merge-request/model/vm';
import { ManageMergeRequest } from '@/features/manage-merge-request/ui';
import { actionIcons } from '@/features/manage-merge-request/ui/action-icons';
import { mergedCommit } from '@/shared/api/gitlab/endpoints/merge-requests/management/merged-commit';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDownToLine,
  ArrowUpRightFromSquare,
  Clock,
  CodePullRequestXmark,
  CommentDot,
  FileCode,
  Pencil,
  ShieldCheck,
} from '@/shared/lib/solid/icons';
import type { SelectOption } from '@/shared/ui/select/model/vm';
import { Select } from '@/shared/ui/select/ui';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
export const MrActionsMenu = withPropsViewModel(
  CloneMergeRequestVM,
  (props) => {
    const detail = useViewModel(MergeRequestDetailVM);
    const downloads = detail.patches;
    const model = props.model;
    const { draftReview } = detail.parentViewModel.mrInfo;
    const [selected, setSelected] = createSignal<ManagementAction>();
    const [approvalRules, setApprovalRules] = createSignal(false);
    const menu = createRef<HTMLDetailsElement>();
    function placeMenu(open: boolean) {
      if (!open) return;
      const trigger = menu.current?.querySelector('summary');
      const panel = menu.current?.querySelector('ul');
      if (!trigger || !panel) return;
      const rect = trigger.getBoundingClientRect();
      const style = getComputedStyle(document.documentElement);
      const reserved = (name: string) =>
        parseFloat(style.getPropertyValue(name)) || 0;
      const below =
        window.innerHeight -
        rect.bottom -
        reserved('--workbench-footer-height') -
        14;
      const above = rect.top - reserved('--workbench-header-height') - 14;
      const flip = below < Math.min(above, panel.scrollHeight, 280);
      panel.style.top = flip ? 'auto' : '100%';
      panel.style.bottom = flip ? 'calc(100% + 4px)' : 'auto';
      panel.style.maxHeight = `min(55dvh, ${Math.max(80, flip ? above : below)}px)`;
      panel.scrollTop = 0;
    }
    function moveInMenu(event: KeyboardEvent) {
      const list = menu.current;
      if (
        !list ||
        !(event.target instanceof HTMLElement) ||
        !list.contains(event.target)
      )
        return;
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const items = Array.from(
        list.querySelectorAll<HTMLElement>('ul a,ul button:enabled'),
      );
      if (!items.length) return;
      if (!list.open) {
        list.open = true;
        placeMenu(true);
      }
      const index = items.indexOf(event.target);
      if (event.key === 'Home') items[0].focus();
      else if (event.key === 'End' || (index === -1 && event.key === 'ArrowUp'))
        items[items.length - 1].focus();
      else
        items[
          (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
            items.length
        ].focus();
    }
    const busy = () =>
      !!detail.parentViewModel.mrInfo.actionInProgress ||
      detail.merge.isMerging;
    const permissions = createMemo(() =>
      requestPermissions(
        props.context?.project,
        props.request,
        detail.parentViewModel.mrInfo.currentUserId,
        detail.metadata.metadata.data,
      ),
    );
    const canResolveConflicts = () =>
      permissions().resolveConflicts &&
      props.request.state === 'opened' &&
      (props.request.has_conflicts ||
        props.request.detailed_merge_status === 'conflict');
    const canReopen = () =>
      props.request.state === 'closed' &&
      permissions().update &&
      !props.request.discussion_locked;
    const addApprovalRules = (options: SelectOption[]) => {
      const provider = props.context?.connection.provider;
      if (!provider || provider === 'gitlab')
        options.push({
          icon: <ShieldCheck />,
          id: 'approval-rules',
          label: t('approvalRules.title'),
          onSelect: busy() ? undefined : () => setApprovalRules(true),
        });
    };
    const addDraftAction = (options: SelectOption[]) => {
      if (draftReview.supported) {
        options.push({
          id: 'draft-review',
          icon: <CommentDot />,
          label: (
            <span data-review-menu>
              {t(
                draftReview.notes.length
                  ? 'draftReview.title'
                  : 'draftReview.submit',
              )}
            </span>
          ),
          onSelect: busy() || draftReview.saving ? undefined : draftReview.open,
        });
      }
    };
    const addDownloads = (options: SelectOption[]) => {
      if (downloads.available) {
        for (const format of ['diff', 'patch'] as const) {
          options.push({
            id: `download-${format}`,
            separatorBefore: format === 'diff',
            icon: <ArrowDownToLine />,
            label: (
              <span data-patch-format={format}>
                {t(
                  format === 'diff' ? 'patchExport.diff' : 'patchExport.patch',
                )}
              </span>
            ),
            onSelect: downloads.busy
              ? undefined
              : () => void downloads.save(format),
          });
        }
      }
    };
    const addTodo = (options: SelectOption[]) => {
      const todo = detail.todo;
      const action = todo.pending ? 'todo_done' : 'todo';
      const TodoIcon = actionIcons[action];
      options.push({
        id: 'todo',
        icon: <TodoIcon />,
        label: todo.loading
          ? t('mrManage.todoChecking')
          : t(actionLabels[action]),
        onSelect:
          busy() || todo.loading ? undefined : () => setSelected(action),
      });
    };
    const addTime = (options: SelectOption[]) => {
      if (
        !detail.timeScope ||
        (!permissions().time && !props.request.time_stats)
      )
        return;
      options.push({
        icon: <Clock />,
        id: 'time',
        label: t('issues.time'),
        onSelect: busy() ? undefined : detail.openTime,
      });
    };
    const managementOptions = (hasPrevious: boolean) => {
      const options: SelectOption[] = [];
      const { request } = props;
      if (!props.context) return options;
      const add = (action: ManagementAction, separatorBefore = false) => {
        const Icon = actionIcons[action];
        options.push({
          icon: <Icon />,
          id: action,
          label: t(actionLabels[action]),
          separatorBefore,
          onSelect: busy() ? undefined : () => setSelected(action),
        });
      };
      const access = permissions();
      if (access.update) add('edit', hasPrevious);
      add('dependencies', !access.update && hasPrevious);
      addApprovalRules(options);
      addDraftAction(options);
      const merged = mergedCommit(request);
      if (merged && access.revert) add('revert');
      if (merged && access.cherryPick) add('cherry_pick');
      if (canResolveConflicts()) add('conflicts');
      if (canReopen()) add('reopen');
      if (request.state === 'opened' && access.pushSource) add('rebase');
      if (request.state === 'opened' && access.pipeline) add('pipelines');
      addDownloads(options);
      add(request.subscribed ? 'unsubscribe' : 'subscribe', true);
      addTodo(options);
      addTime(options);
      if (access.manage) add(request.discussion_locked ? 'unlock' : 'lock');
      return options;
    };
    const options = createMemo(() => {
      const options: SelectOption[] = [];
      const { request } = props;
      if (model.available) {
        options.push({
          id: 'clone',
          icon: <ArrowDownToLine />,
          label: t('localCopies.clone'),
          onSelect: model.busy ? undefined : model.clone,
        });
      }
      for (const [url, project] of detail.parentViewModel.jiraSummary
        .jiraProjects) {
        options.push({
          id: url,
          label: `Jira · ${project}`,
          ariaLabel: t('review.openProjectInJira', {
            v1: project,
          }),
          icon: <ArrowUpRightFromSquare />,
          href: url,
          target: '_blank',
        });
      }
      options.push(...managementOptions(options.length > 0));
      const closable =
        permissions().update &&
        (request.state === 'opened' || request.state === 'locked');
      if (closable) {
        const { actionInProgress } = detail.parentViewModel.mrInfo;
        options.push({
          id: 'close',
          label: t(
            actionInProgress === 'close' ? 'review.closing' : 'common.close',
          ),
          icon: <CodePullRequestXmark />,
          separatorBefore: options.length > 0,
          onSelect: busy() ? undefined : detail.showCloseMrDialog,
        });
      }
      if (props.context && permissions().remove) {
        const Icon = actionIcons.delete;
        options.push({
          id: 'delete',
          icon: <Icon className="text-[var(--color-danger-fg)]" />,
          label: (
            <span class="text-[var(--color-danger-fg)]">
              {t(actionLabels.delete)}
            </span>
          ),
          separatorBefore: !closable,
          onSelect: busy() ? undefined : () => setSelected('delete'),
        });
      }
      return options;
    });
    return (
      <>
        <Show when={approvalRules() && props.context}>
          {(scope) => (
            <ApprovalRules
              project={scope().project}
              request={props.request}
              connection={scope().connection}
              onClose={() => setApprovalRules(false)}
              onChanged={() =>
                void detail.parentViewModel.mrInfo
                  .refreshMetadata()
                  .catch(() => undefined)
              }
            />
          )}
        </Show>
        <Show when={selected()} keyed>
          {(action) => (
            <Show when={props.context}>
              {(scope) => (
                <ManageMergeRequest
                  action={action}
                  project={scope().project}
                  connection={scope().connection}
                  request={props.request}
                  todo={detail.todo.pending}
                  canEditDependencies={permissions().update}
                  canManageMetadata={permissions().manage}
                  canUploadFile={permissions().uploadFile}
                  onClose={() => setSelected(undefined)}
                  onChanged={() =>
                    void detail.parentViewModel.mrInfo
                      .refreshMetadata()
                      .catch(() => undefined)
                  }
                />
              )}
            </Show>
          )}
        </Show>
        {options().length > 0 && (
          <div
            class="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1"
            onKeyDown={moveInMenu}
          >
            {model.error && (
              <span role="alert" class="text-[var(--color-danger-fg)] text-xs">
                {model.error}
              </span>
            )}
            <PatchFeedback
              busy={downloads.busy}
              fallback={downloads.fallback}
            />
            {model.busy || model.path ? (
              <span
                role="status"
                class="break-all text-fg-muted text-xs"
                title={model.path || undefined}
              >
                {t(model.busy ? 'localCopies.cloning' : 'localCopies.cloned')}
              </span>
            ) : null}
            <Show when={detail.suggestions.items.length > 0}>
              <button
                type="button"
                data-testid="mr-suggestions-open"
                class="gh-btn gh-btn-sm"
                aria-haspopup="dialog"
                aria-label={t('suggestions.count', {
                  count: detail.suggestions.pendingCount,
                })}
                title={t('suggestions.title')}
                disabled={busy() || draftReview.saving}
                onClick={() => detail.suggestions.open()}
              >
                <FileCode aria-hidden="true" />
                <span class="@xl:inline hidden">{t('suggestions.short')}</span>
                {detail.suggestions.pendingCount}
              </button>
            </Show>
            <Show when={draftReview.notes.length > 0}>
              <button
                type="button"
                data-draft-review
                class="gh-btn gh-btn-sm bg-[var(--glass-selected)] text-[var(--glass-accent)]"
                aria-label={t('draftReview.count', {
                  count: draftReview.notes.length,
                })}
                title={t('draftReview.title')}
                disabled={draftReview.saving}
                onClick={draftReview.open}
              >
                <CommentDot aria-hidden="true" />
                <span class="@xl:inline hidden">{t('draftReview.short')}</span>
                {draftReview.notes.length}
              </button>
            </Show>
            <Show when={props.context && permissions().update}>
              <button
                type="button"
                aria-label={t('mrManage.edit')}
                title={t('mrManage.edit')}
                class="gh-btn gh-btn-icon gh-btn-quiet @2xl:inline-flex hidden"
                disabled={busy()}
                onClick={() => setSelected('edit')}
              >
                <Pencil />
              </button>
            </Show>
            <Select
              className="[&_li>button]:min-h-8 [&_ul]:max-h-[55dvh] [&_ul]:max-w-[min(19rem,calc(100vw-3.5rem))] [&_ul]:overflow-y-auto [&_ul]:overscroll-contain [&_ul]:text-[13px] [@media(pointer:coarse)]:[&_li>button]:min-h-10"
              menuLabel={t('common.actions')}
              triggerClassName="min-h-8 gap-1.5 rounded-md px-2.5 font-medium text-xs [@media(pointer:coarse)]:min-h-10"
              detailsRef={menu}
              onOpenChange={(open) => {
                placeMenu(open);
                void detail.todo.setOpen(open);
              }}
              options={options()}
            />
          </div>
        )}
      </>
    );
  },
);
