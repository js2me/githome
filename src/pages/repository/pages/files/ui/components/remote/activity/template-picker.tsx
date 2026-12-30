import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, onCleanup, Show } from 'solid-js';
import {
  fileTemplateId,
  type TemplateKind,
} from '@/shared/api/gitlab/endpoints/repository/activity/templates';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { FileTemplates } from '../../../../model/remote/activity/templates';
import { FilesPageVM } from '../../../../model/vm';

export function TemplatePicker(props: {
  kind: TemplateKind;
  hasText: boolean;
  onApply: (text: string) => void;
}) {
  const model = useViewModel(FilesPageVM);
  const templates = new FileTemplates(
    model.connection!,
    model.projectId!,
    props.kind,
  );
  const [confirm, setConfirm] = createSignal(false);
  void templates.load();
  onCleanup(() => templates.dispose());
  const apply = () => {
    setConfirm(false);
    if (
      !templates.content ||
      model.operations.busy ||
      model.operations.discarding
    )
      return;
    props.onApply(templates.content);
  };
  return (
    <Show
      when={templates.choices.length || templates.loading || templates.failed}
    >
      <div class="repository-file-templates">
        <select
          class="gh-input"
          aria-label={t('files.template')}
          value={templates.selected}
          disabled={!templates.choices.length}
          onChange={(event) => void templates.load(event.currentTarget.value)}
        >
          <option value="">{t('files.template')}</option>
          <For each={templates.choices}>
            {(item) => (
              <option value={fileTemplateId(item)}>
                {item.name}
                {item.source_template_project_id
                  ? ` · #${item.source_template_project_id}`
                  : ''}
              </option>
            )}
          </For>
        </select>
        <Show
          when={templates.failed}
          fallback={
            <button
              type="button"
              class="gh-btn"
              disabled={!templates.content || templates.loading}
              onClick={() => (props.hasText ? setConfirm(true) : apply())}
            >
              {t(templates.loading ? 'common.loading' : 'files.applyTemplate')}
            </button>
          }
        >
          <button
            type="button"
            class="gh-btn"
            onClick={() => void templates.load(templates.selected)}
          >
            {t('common.retry')}
          </button>
          <span class="gh-error basis-full" role="alert">
            {t('files.templateError')}
          </span>
        </Show>
        <Show when={confirm()}>
          <ConfirmDialog
            title={t('files.replaceText')}
            confirmLabel={t('files.applyTemplate')}
            danger
            onCancel={() => setConfirm(false)}
            onConfirm={apply}
          >
            {t('files.replaceTextHint')}
          </ConfirmDialog>
        </Show>
      </div>
    </Show>
  );
}
