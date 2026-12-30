import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createResource,
  createSignal,
  createUniqueId,
  Show,
} from 'solid-js';
import { getProjectBranches } from '@/shared/api/gitlab/endpoints/repository/get-project-branches';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRight,
  ChevronRight,
  Eye,
  Pencil,
  Sliders,
} from '@/shared/lib/solid/icons';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { localDateTime, titleFromBranch } from '../../model/fields';
import { ManageMergeRequestVM } from '../../model/vm';
import { Preview } from './compare/preview';
import { Metadata } from './metadata';
import { BranchField } from './picker/branch-field';
import { TemplateField } from './picker/template-field';

export function Fields(props: {
  onReady: (ready: boolean) => void;
  onDraft: () => void;
}) {
  const model = useViewModel(ManageMergeRequestVM);
  const { request, connection, project, unmountSignal } = model;
  const [branches] = createResource(() =>
    getProjectBranches(connection, project.id, unmountSignal),
  );
  const [forkTarget] = createResource(
    () => (model.targetId === project.id ? false : model.targetId),
    (id) => getProjectBranches(connection, id, unmountSignal),
  );
  const fork = project.forked_from_project;
  const upstream = () => model.targetId !== project.id;
  const targetBranches = () => (upstream() ? forkTarget : branches);
  const initialSource =
    request?.source_branch ?? model.payload.initialSourceBranch ?? '';
  const [source, setSource] = createSignal(initialSource);
  createEffect(() => {
    if (request || !source().trim() || model.target.branch != null) return;
    void model.target.routing.load(
      {
        connection,
        projectId: model.targetId,
        projectPath:
          (upstream()
            ? fork?.path_with_namespace
            : project.path_with_namespace) ?? '',
      },
      unmountSignal,
    );
  });
  const matching = () => model.target.routing.match(source());
  const pending = () =>
    model.target.branch == null && model.target.routing.pending;
  const target = () => {
    const options = targetBranches();
    if (model.target.branch != null) return model.target.branch;
    const rule = matching();
    if (rule) return rule.targetBranch;
    const defaultTarget =
      (upstream() ? fork?.default_branch : project.default_branch) ??
      (!options.error && !options.loading
        ? options()?.find((item) => item.default)?.name
        : undefined) ??
      '';
    return !upstream() &&
      !request &&
      defaultTarget === initialSource &&
      source() === initialSource
      ? ''
      : defaultTarget;
  };
  const [title, setTitle] = createSignal(
    request?.title ?? titleFromBranch(initialSource),
  );
  const description = () => model.description.text;
  const [templatePending, setTemplatePending] = createSignal(false);
  const [preview, setPreview] = createSignal(false);
  const titleId = createUniqueId();
  const descriptionId = createUniqueId();
  let manualTitle = !!request;
  const sameBranch = () =>
    !!source().trim() &&
    source().trim() === target().trim() &&
    !upstream() &&
    (!request?.source_project_id || request.source_project_id === project.id);
  createEffect(() =>
    props.onReady(
      !model.uploading &&
        !pending() &&
        !templatePending() &&
        !!(title().trim() && source().trim() && target().trim()) &&
        !sameBranch(),
    ),
  );
  return (
    <div class="mr-composer">
      <div class="mr-content">
        <Show when={!request && fork}>
          <label class="gh-field">
            {t('mrManage.targetProject')}
            <select
              class="gh-input"
              name="targetProject"
              value={String(model.targetId)}
              disabled={model.uploading}
              onChange={(event) => {
                model.selectTarget(Number(event.currentTarget.value));
              }}
            >
              <option value={project.id}>{project.path_with_namespace}</option>
              <option value={fork?.id}>
                {fork?.path_with_namespace ||
                  `${t('mrManage.upstream')} #${fork?.id}`}
              </option>
            </select>
          </label>
        </Show>
        <div class="mr-direction">
          <BranchField
            name="source"
            value={source()}
            readOnly={!!request}
            branches={branches}
            onChange={(name) => {
              setSource(name);
              if (!manualTitle) setTitle(titleFromBranch(name));
              props.onDraft();
            }}
          />
          <ArrowRight className="mr-arrow" aria-hidden="true" />
          <BranchField
            name="target"
            value={target()}
            readOnly={request?.state === 'merged'}
            branches={targetBranches()}
            onChange={(name) => {
              model.target.chooseBranch(name);
              props.onDraft();
            }}
            invalid={sameBranch()}
          />
        </div>
        <Show when={!request && !!source().trim()}>
          <Show when={pending()}>
            <p role="status" class="gh-hint">
              {t('targetRules.checking')}
            </p>
          </Show>
          <Show
            when={model.target.routing.failed && model.target.branch == null}
          >
            <p role="status" class="gh-hint">
              {t('targetRules.fallback')}
            </p>
          </Show>
          <Show when={matching()}>
            {(rule) => (
              <div
                role="status"
                class="gh-hint flex min-w-0 flex-wrap items-center gap-1.5"
                data-target-rule
              >
                <span class="break-all">
                  {t('targetRules.applies', {
                    name: rule().name,
                    branch: rule().targetBranch,
                  })}
                </span>
                {model.target.branch != null && (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm"
                    onClick={() => {
                      model.target.chooseBranch();
                      props.onDraft();
                    }}
                  >
                    {t('targetRules.use')}
                  </button>
                )}
              </div>
            )}
          </Show>
        </Show>
        <Show when={sameBranch()}>
          <p role="alert" class="gh-error">
            {t('mrManage.sameBranch')}
          </p>
        </Show>
        {!request && (
          <Preview source={source()} target={pending() ? '' : target()} />
        )}
        <div class="gh-field">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label for={titleId}>{t('issues.issueTitle')}</label>
            {!request && (
              <label class="mr-check">
                <input type="checkbox" name="draft" />
                {t('review.draft')}
              </label>
            )}
          </div>
          <input
            id={titleId}
            class="gh-input"
            name="title"
            maxlength={255}
            required
            placeholder={t('mrManage.titleHint')}
            value={title()}
            onInput={(event) => {
              manualTitle = true;
              setTitle(event.currentTarget.value);
            }}
          />
        </div>
        <div class="gh-field">
          <div class="flex flex-wrap items-center gap-1">
            <label class="me-auto" for={descriptionId}>
              {t('review.description')}
            </label>
            <Show when={request?.project_id ?? model.targetId} keyed>
              {(projectId) => (
                <TemplateField
                  projectId={projectId}
                  source={source()}
                  target={target()}
                  title={title()}
                  onPending={setTemplatePending}
                  onDraft={props.onDraft}
                  onApplied={() => {
                    setPreview(false);
                    props.onDraft();
                    queueMicrotask(() =>
                      document.getElementById(descriptionId)?.focus(),
                    );
                  }}
                />
              )}
            </Show>
            <button
              class="gh-btn gh-btn-sm gh-btn-quiet mr-show-preview"
              type="button"
              disabled={!description().trim() && !preview()}
              aria-pressed={preview()}
              aria-label={t(preview() ? 'mrMetadata.edit' : 'issues.preview')}
              title={t(preview() ? 'mrMetadata.edit' : 'issues.preview')}
              onClick={() => setPreview(!preview())}
            >
              {preview() ? <Pencil /> : <Eye />}
              <span>{t(preview() ? 'mrMetadata.edit' : 'issues.preview')}</span>
            </button>
          </div>
          <div hidden={preview()}>
            <GitlabCommentEditor
              id={descriptionId}
              projectId={
                model.payload.canUploadFile === false ? null : model.targetId
              }
              onUploadPending={model.setUploading}
              bindUploadsToProject={!request && !!fork}
              name="description"
              rows={5}
              editorClassName="mr-description"
              className="font-normal text-sm"
              value={description()}
              placeholder={t('mrManage.descriptionHint')}
              onChange={model.description.edit}
              onInput={props.onDraft}
            />
          </div>
          <Show when={preview()}>
            <GitLabMarkdown
              connection={connection}
              projectId={model.targetId}
              projectPath={
                upstream()
                  ? (fork?.path_with_namespace ?? '')
                  : project.path_with_namespace
              }
              text={description()}
              className="mr-preview"
            />
          </Show>
        </div>
        <Show when={!request || request.state === 'opened'}>
          <details class="mr-settings" open={!!request?.merge_after}>
            <summary>
              <Sliders aria-hidden="true" />
              {t('review.mergeSettings')}
              <ChevronRight className="ms-auto" aria-hidden="true" />
            </summary>
            <div class="grid min-w-0 gap-3 py-2">
              <label class="mr-check">
                <input
                  type="checkbox"
                  name="squash"
                  checked={request?.squash}
                />
                {t('review.squashCommits')}
              </label>
              <label class="mr-check">
                <input
                  type="checkbox"
                  name="remove"
                  checked={request?.force_remove_source_branch}
                />
                {t('review.deleteSourceBranch')}
              </label>
              {(upstream() ||
                (request?.source_project_id &&
                  request.source_project_id !== project.id)) && (
                <label class="mr-check">
                  <input
                    type="checkbox"
                    name="collaboration"
                    checked={model.target.collaboration}
                    onChange={(event) => {
                      model.target.collaboration = event.currentTarget.checked;
                    }}
                  />
                  {t('mrManage.collaboration')}
                </label>
              )}
              <label class="gh-field">
                {t('mrManage.after')}
                <input
                  class="gh-input"
                  name="after"
                  type="datetime-local"
                  value={localDateTime(request?.merge_after)}
                />
              </label>
            </div>
          </details>
        </Show>
      </div>
      <Show
        when={model.payload.canManageMetadata !== false && model.targetId}
        keyed
      >
        {(_targetId) => <Metadata />}
      </Show>
    </div>
  );
}
