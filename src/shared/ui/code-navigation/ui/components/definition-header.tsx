import {
  ArrowLeft,
  ArrowUpRightFromSquare,
  Code,
  Xmark,
} from '@gravity-ui/icons';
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
    <header className="code-navigation-header">
      {back ? (
        <button
          type="button"
          aria-label={t('forge.back')}
          title={t('forge.back')}
          className="code-navigation-action"
          onClick={back}
        >
          <ArrowLeft aria-hidden className="size-4" />
        </button>
      ) : (
        <span className="code-navigation-symbol" aria-hidden>
          <Code className="size-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-[13px]">
          {target?.name || t('navigation.definition')}
        </div>
        {target && (
          <div
            className="truncate font-mono text-[11px] text-fg-muted"
            title={target.path}
          >
            {target.path}:{target.range.start.line}
          </div>
        )}
      </div>
      {target && (
        <Link
          className="code-navigation-action code-navigation-open"
          href={source.href(target)}
          title={t('diff.openInFiles')}
          aria-label={t('diff.openInFiles')}
          onClick={close}
        >
          <ArrowUpRightFromSquare aria-hidden className="size-3.5" />
          <span className="max-sm:sr-only">Files</span>
        </Link>
      )}
      <button
        className="code-navigation-action"
        type="button"
        aria-label={t('common.close')}
        title={t('common.close')}
        onClick={close}
      >
        <Xmark aria-hidden className="size-4" />
      </button>
    </header>
  );
}
