import { t } from '@/shared/lib/i18n';
import {
  ArrowLeft,
  ArrowUpRightFromSquare,
  Code,
  Xmark,
} from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import type { Preview } from '../../model/vm';
export function DefinitionHeader(_props: {
  entry: Preview;
  back?: () => void;
  close: () => void;
}) {
  return (
    <header class="code-navigation-header">
      {_props.back ? (
        <button
          type="button"
          aria-label={t('forge.back')}
          title={t('forge.back')}
          class="code-navigation-action"
          onClick={_props.back}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </button>
      ) : (
        <span class="code-navigation-symbol" aria-hidden="true">
          <Code className="size-4" />
        </span>
      )}
      <div class="min-w-0 flex-1">
        <div class="truncate font-semibold text-[13px]">
          {_props.entry.target?.name || t('navigation.definition')}
        </div>
        {_props.entry.target && (
          <div
            class="truncate font-mono text-[11px] text-fg-muted"
            title={_props.entry.target.path}
          >
            {_props.entry.target.path}:{_props.entry.target.range.start.line}
          </div>
        )}
      </div>
      {_props.entry.target && (
        <Link
          className="code-navigation-action code-navigation-open"
          href={_props.entry.source.href(_props.entry.target)}
          title={t('diff.openInFiles')}
          aria-label={t('diff.openInFiles')}
          onClick={_props.close}
        >
          <ArrowUpRightFromSquare aria-hidden="true" className="size-3.5" />
          <span class="max-sm:sr-only">Files</span>
        </Link>
      )}
      <button
        class="code-navigation-action"
        type="button"
        aria-label={t('common.close')}
        title={t('common.close')}
        onClick={_props.close}
      >
        <Xmark aria-hidden="true" className="size-4" />
      </button>
    </header>
  );
}
