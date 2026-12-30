import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, File as FileIcon } from '@/shared/lib/solid/icons';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { Popup } from '@/shared/ui/popup/ui';
import { createPicker } from '../../../model/picker';
import {
  createTemplates,
  type TemplateOptions,
} from '../../../model/templates/controller';
import { ManageMergeRequestVM } from '../../../model/vm';
import { SearchPanel } from './search-panel';

export function TemplateField(props: TemplateOptions) {
  const model = useViewModel(ManageMergeRequestVM);
  const templates = createTemplates(model, props);
  const choices = () => templates.options()?.choices ?? [];
  const label = () => t('mrManage.template');
  const selected = () =>
    choices().find((item) => item.id === model.description.templateId);
  const id = createUniqueId();
  let trigger!: HTMLButtonElement;
  const picker = createPicker(choices, (item) => {
    const template = choices().find((choice) => choice.id === item.id);
    picker.close();
    trigger.focus({ preventScroll: true });
    if (template) void templates.choose(template);
  });
  return (
    <>
      <Show when={templates.canExpand()}>
        <button
          class="gh-btn gh-btn-sm gh-btn-quiet"
          type="button"
          disabled={model.writing || templates.busy()}
          onClick={templates.expand}
        >
          {t('mrManage.expandVariables')}
        </button>
      </Show>
      <Show when={templates.failed()}>
        <button
          type="button"
          class="gh-btn gh-btn-sm gh-btn-quiet text-[var(--color-danger-fg)]"
          title={t('mrManage.templateError')}
          onClick={templates.retry}
        >
          {t('mrManage.templateRetry')}
        </button>
      </Show>
      <Show when={choices().length || templates.loading()}>
        <Popup isOpen={picker.open()} onClose={picker.close}>
          <Popup.Trigger>
            {(ref) => (
              <button
                type="button"
                ref={(element) => {
                  trigger = element;
                  ref(element);
                }}
                class="gh-btn gh-btn-sm gh-btn-quiet mr-template"
                aria-label={label()}
                title={selected()?.name ?? label()}
                aria-haspopup="dialog"
                aria-expanded={picker.open()}
                aria-busy={templates.loading()}
                disabled={
                  model.writing || templates.busy() || !choices().length
                }
                onClick={() =>
                  picker.open() ? picker.close() : picker.search('')
                }
              >
                <FileIcon aria-hidden="true" />
                <span class="truncate">
                  {templates.loading()
                    ? t('common.loading')
                    : (selected()?.name ?? t('mrManage.chooseTemplate'))}
                </span>
                <ChevronDown aria-hidden="true" />
              </button>
            )}
          </Popup.Trigger>
          <SearchPanel
            id={id}
            picker={picker}
            label={label()}
            placeholder={t('mrManage.findTemplate')}
            selected={selected() ? [selected()!.id] : []}
          />
        </Popup>
      </Show>
      <Show when={templates.proposal()} keyed>
        {(proposal) => (
          <Portal>
            <ConfirmDialog
              className="mr-template-replace"
              title={t('mrManage.replaceDescription')}
              confirmLabel={t('mrManage.applyTemplate')}
              blocked={model.writing}
              onCancel={() => {
                templates.cancel();
                queueMicrotask(() => trigger?.focus({ preventScroll: true }));
              }}
              onConfirm={() => templates.apply(proposal)}
            >
              <p>{t('mrManage.replaceHint', { name: proposal.name })}</p>
              <pre class="mt-3 max-h-[45dvh] overflow-auto whitespace-pre-wrap rounded-md bg-canvas-subtle p-3 text-xs">
                {proposal.text}
              </pre>
            </ConfirmDialog>
          </Portal>
        )}
      </Show>
    </>
  );
}
