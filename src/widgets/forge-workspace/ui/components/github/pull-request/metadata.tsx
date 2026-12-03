import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { RequestLabels } from '@/widgets/request-review/ui/components/metadata/label-section';
import type { GithubPullMetadata } from '../../../../model/github/pull-request/metadata';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

export const GithubPullMetadataPanel = observer(
  ({ model }: { model: GithubPullMetadata }) => (
    <RequestLabels
      labels={model.appliedLabels}
      onEdit={model.canSetLabels ? model.toggleLabels : undefined}
      expanded={model.canSetLabels ? model.editingLabels : undefined}
      busy={model.busy}
      alongside={
        model.editingLabels && model.canSetLabels
          ? (label) => (
              <button
                type="button"
                className="glass-control rounded px-1 text-xs"
                disabled={model.busy}
                title={label.name}
                onClick={() => void model.changeLabel(label.name, false)}
              >
                ×
              </button>
            )
          : undefined
      }
    >
      {model.editingLabels && model.canSetLabels && (
        <>
          <select
            aria-label={t('mrMetadata.labels')}
            className="glass-input rounded px-2 py-1 text-sm"
            value=""
            disabled={model.busy}
            onChange={(event) =>
              void model.changeLabel(event.target.value, true)
            }
          >
            <option value="">{t('mrMetadata.editLabels')}</option>
            {model.availableLabels.map(({ name, id }) => (
              <option key={id} value={name}>
                {name}
              </option>
            ))}
          </select>
          <ForgeQueryStatus query={model.labels} />
          <ForgeLoadMore query={model.labels} />
        </>
      )}
      {model.error && <p role="alert">{model.error}</p>}
    </RequestLabels>
  ),
);
