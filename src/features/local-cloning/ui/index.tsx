import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { CloneMergeRequestVM } from '../model/vm';

export const CloneMergeRequest = withPropsViewModel(
  CloneMergeRequestVM,
  ({ model }) => (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <button
        type="button"
        className="glass-control rounded-md px-2.5 py-1.5 font-semibold text-xs"
        disabled={model.busy}
        onClick={model.clone}
      >
        {t(model.busy ? 'localCopies.cloning' : 'localCopies.clone')}
      </button>
      {model.error && (
        <span role="alert" className="text-[var(--color-danger-fg)] text-xs">
          {model.error}
        </span>
      )}
      {model.path && (
        <span
          role="status"
          className="break-all text-fg-muted text-xs"
          title={model.path}
        >
          {t('localCopies.cloned')}
        </span>
      )}
    </div>
  ),
);
