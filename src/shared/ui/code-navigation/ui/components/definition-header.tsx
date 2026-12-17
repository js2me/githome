import { Link } from 'mobx-route/react';
import { t } from '@/shared/lib/i18n';
import type { Preview } from '../../model/vm';
export function DefinitionHeader({
  entry,
  back,
  close,
}: {
  entry: Preview;
  back?: () => void;
  close: () => void;
}) {
  const { target, source } = entry;
  return (
    <header className="flex items-center gap-2 border-b px-3 py-2 text-xs">
      {back && (
        <button type="button" aria-label={t('forge.back')} onClick={back}>
          ←
        </button>
      )}
      <span className="min-w-0 flex-1 truncate font-mono" title={target?.path}>
        {target && `${target.path}:${target.range.start.line}`}
      </span>
      {target && (
        <Link
          className="glass-control rounded px-2 py-1"
          href={source.href(target)}
          onClick={close}
        >
          {t('diff.openInFiles')}
        </Link>
      )}
      <button
        className="px-1 text-base"
        type="button"
        aria-label={t('common.close')}
        onClick={close}
      >
        ×
      </button>
    </header>
  );
}
