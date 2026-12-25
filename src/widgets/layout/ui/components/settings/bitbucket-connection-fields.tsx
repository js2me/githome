import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { LayoutVM } from '../../../model/vm';
export const BitbucketConnectionFields = () => {
  const model = useViewModel(LayoutVM);

  return (
    <>
      <label class="mb-4 grid gap-1.5 font-semibold text-sm">
        {t('forge.atlassianEmail')}
        <input
          class="glass-input min-w-0 rounded-xl px-3.5 py-2.5 font-normal"
          type="email"
          autocomplete="off"
          value={model.draftBitbucketEmail}
          onInput={(event) => model.setDraftBitbucketEmail(event.target.value)}
        />
      </label>
      <label class="mb-4 grid gap-1.5 font-semibold text-sm">
        {t('forge.bitbucketWorkspace')}
        <input
          class="glass-input min-w-0 rounded-xl px-3.5 py-2.5 font-normal"
          type="text"
          autocomplete="off"
          autoCapitalize="none"
          spellcheck={false}
          value={model.draftBitbucketWorkspace}
          onInput={(event) =>
            model.setDraftBitbucketWorkspace(event.target.value)
          }
        />
      </label>
    </>
  );
};
