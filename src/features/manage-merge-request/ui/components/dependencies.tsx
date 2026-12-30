import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ManageMergeRequestVM } from '../../model/vm';
import { DependencyList } from './dependency-list';

export function Dependencies(props: { onReady: (ready: boolean) => void }) {
  const model = useViewModel(ManageMergeRequestVM);
  const [loaded, setLoaded] = createSignal(false);
  const editable = () =>
    loaded() && model.payload.canEditDependencies !== false;
  createEffect(() => props.onReady(editable()));
  return (
    <>
      <DependencyList onReady={setLoaded} />
      <DependencyList reverse />
      <Show when={editable()}>
        <label class="gh-field">
          {t('mrManage.direction')}
          <select class="gh-input" name="direction">
            <option value="blockedBy">{t('mrManage.blockedBy')}</option>
            <option value="blocks">{t('mrManage.blocks')}</option>
          </select>
        </label>
        <label class="gh-field">
          {t('mrManage.reference')}
          <input class="gh-input" required name="reference" placeholder="!42" />
        </label>
      </Show>
    </>
  );
}
