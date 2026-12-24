import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import {
  PipelineStatus,
  pipelineStatusLabel,
} from '@/entities/gitlab-pipelines';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronLeft, ChevronRight } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { PipelineRelationCardVM } from '../../../model/pipeline-relation-card';
import { PipelineJobAction } from '../jobs/pipeline-job-action';
export const PipelineRelationCard = withPropsViewModel(
  PipelineRelationCardVM,
  ({ model }) => {
    const _values = mergeProps(
      {
        upstream: false,
      },
      () => model.payload,
    );
    const href = derived(() => parseWebUrl(_values.pipeline.web_url)?.href);
    const canOpen = derived(() => model.project !== undefined);
    const action = derived(() => model.pending ?? model.action);
    const Chevron = _values.upstream ? ChevronLeft : ChevronRight;
    const heading = derived(
      () =>
        _values.pipeline.name ||
        _values.name ||
        _values.pipeline.project_path ||
        _values.pipeline.ref,
    );
    const sameProject = derived(
      () =>
        (_values.pipeline.project_id != null &&
          _values.pipeline.project_id === _values.details.projectId) ||
        (_values.details.projectPath &&
          _values.pipeline.project_path === _values.details.projectPath),
    );
    const child = derived(
      () =>
        !_values.upstream &&
        (_values.pipeline.source === 'parent_pipeline' ||
          (_values.pipeline.source == null && sameProject.value)),
    );
    const title = (
      <>
        <PipelineStatus status={_values.pipeline.status} iconOnly compact />
        <span class="min-w-0 font-semibold [overflow-wrap:anywhere]">
          {heading.value}
        </span>
      </>
    );
    return (
      <li class="pipeline-relation">
        <div class="pipeline-relation-row">
          {canOpen.value ? (
            <button
              type="button"
              class="pipeline-relation-title pipeline-relation-link"
              aria-label={`${t('pipelines.openPipeline', {
                v1: _values.pipeline.id,
              })} · ${heading.value} · ${pipelineStatusLabel(_values.pipeline.status)}`}
              onClick={() => _values.details.openRelated(_values.pipeline)}
            >
              {_values.upstream && (
                <Chevron
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              )}
              {title}
              {!_values.upstream && (
                <Chevron
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
              )}
            </button>
          ) : (
            <div class="pipeline-relation-title">{title}</div>
          )}
          <div class="pipeline-relation-meta">
            <span>#{_values.pipeline.id}</span>
            {href.value && (
              <CopyButton
                className="glass-control grid size-7 place-items-center rounded-md"
                value={href.value}
                iconOnly
              />
            )}
            {child.value && <span>{t('pipelines.childPipeline')}</span>}
            {action.value && (
              <PipelineJobAction
                action={action.value}
                target={{
                  pipeline: _values.pipeline.id,
                }}
                busy={Boolean(model.pending)}
                disabled={Boolean(model.pending)}
                onRun={() => void model.runAction()}
              />
            )}
          </div>
        </div>
        {!!_values.name && _values.name !== heading.value && (
          <p class="truncate text-fg-muted text-xs" title={_values.name}>
            {_values.name}
          </p>
        )}
        {model.error && (
          <p
            role="alert"
            class="text-[var(--color-danger-fg)] text-xs [overflow-wrap:anywhere]"
          >
            {model.error}
          </p>
        )}
      </li>
    );
  },
);
