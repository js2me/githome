import { Lock } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { useId } from 'react';
import { getLocale, t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import type { VersionsPageVM } from '../../model/vm';
import { TagPipeline } from './tag-pipeline';

const button = 'glass-control rounded-lg px-3 py-1.5 text-sm';

export const TagPreviewDialog = observer(
  ({ model, name }: { model: VersionsPageVM; name: string }) => {
    const titleId = useId();
    const { data: tag, error, isFetching } = model.tag;
    const commitHref = tag && model.commitHref(tag.commit);

    return (
      <GlassDialog
        ref={model.bindTagPreview}
        onClose={(event) => {
          if (event.target === event.currentTarget) model.closeTagPreview();
        }}
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-[min(38rem,calc(100%-2rem))] overflow-y-auto p-5"
      >
        <h2 id={titleId} className="wrap-anywhere mb-4 font-semibold text-lg">
          {name}
        </h2>
        {error ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p role="alert">{t('versions.loadTagError')}</p>
            <button
              type="button"
              className={button}
              disabled={isFetching}
              onClick={() => void model.tag.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        ) : tag ? (
          <div className="space-y-3 text-sm">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
              <dt className="text-fg-muted">{t('common.commit')}</dt>
              <dd>
                {commitHref ? (
                  <Link
                    href={commitHref}
                    className="font-mono text-fg-link hover:underline"
                    onClick={model.closeTagPreview}
                  >
                    {tag.commit.short_id}
                  </Link>
                ) : (
                  <code>{tag.commit.short_id}</code>
                )}
              </dd>
              {tag.created_at && (
                <>
                  <dt className="text-fg-muted">{t('versions.createdOn')}</dt>
                  <dd>
                    <time dateTime={tag.created_at}>
                      {new Date(tag.created_at).toLocaleDateString(
                        getLocale(),
                        { dateStyle: 'medium' },
                      )}
                    </time>
                  </dd>
                </>
              )}
            </dl>
            {tag.protected && (
              <p className="flex items-center gap-1.5 text-fg-muted">
                <Lock className="size-3.5" aria-hidden />
                {t('versions.protectedTag')}
              </p>
            )}
            {tag.message && (
              <p className="wrap-anywhere whitespace-pre-wrap">{tag.message}</p>
            )}
            {model.project && (
              <TagPipeline project={model.project} tag={tag} variant="card" />
            )}
          </div>
        ) : (
          <p role="status" className="text-fg-muted text-sm">
            {t('common.loading')}
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            className={button}
            onClick={(event) => event.currentTarget.closest('dialog')?.close()}
          >
            {t('common.close')}
          </button>
        </div>
      </GlassDialog>
    );
  },
);
