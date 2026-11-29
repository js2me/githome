import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubPullMetadata } from '../../../model/github/pull-request/metadata';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

export const GithubPullMetadataPanel = observer(
  ({ model }: { model: GithubPullMetadata }) => (
    <section className="grid min-w-0 gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-fg-muted text-sm">
          {t('mrMetadata.labels')}
        </h2>
        {model.canSetLabels && (
          <button
            type="button"
            className="glass-control rounded px-2 py-1 text-sm"
            aria-expanded={model.editingLabels}
            onClick={model.toggleLabels}
          >
            {t('mrMetadata.editLabels')}
          </button>
        )}
      </div>
      <ul className="flex flex-wrap gap-2">
        {model.appliedLabels.map((label) => (
          <li
            className="glass-control flex items-center gap-1 rounded-full px-2 py-1 text-xs"
            key={label.id}
          >
            <span
              className="size-2 rounded-full"
              style={{
                backgroundColor: /^[a-f\d]{6}$/i.test(label.color)
                  ? `#${label.color}`
                  : undefined,
              }}
            />
            <span>{label.name}</span>
            {model.editingLabels && model.canSetLabels && (
              <button
                type="button"
                className="px-1"
                disabled={model.busy}
                title={label.name}
                onClick={() => void model.changeLabel(label.name, false)}
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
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
      <div className="flex flex-wrap gap-2">
        {(['+1', '-1'] as const).map((content) => (
          <button
            type="button"
            key={content}
            className="glass-control rounded-lg px-2 py-1 text-sm"
            aria-pressed={Boolean(model.vote(content))}
            disabled={
              model.busy ||
              !model.reactions.data ||
              model.review.account.data?.id == null
            }
            onClick={() => void model.react(content)}
          >
            {content === '+1' ? '👍' : '👎'} {model.voteCount(content)}
          </button>
        ))}
      </div>
      <ForgeQueryStatus query={model.reactions} />
      {model.error && <p role="alert">{model.error}</p>}
    </section>
  ),
);
