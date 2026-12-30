import { type JSX, Match, Show, Switch } from 'solid-js';
import {
  codeFontSizeKey,
  wrapSourceCodeKey,
} from '@/shared/lib/code-view-preferences';
import { t } from '@/shared/lib/i18n';
import { bindElement, styleSize } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffSyntaxHighlightProvider } from '../diff-syntax-highlight';
import { DiffImages } from '../images/diff-images';
import { SplitDiffBody } from '../side-by-side/split-diff-body';
import { DiffBody } from '../virtual-diff-body/virtual-diff-body';
import { DiffFileCollapseBanner } from './diff-file-collapse-banner';
export const DiffFileContent = ({ model }: { model: FileGitDiff }) => {
  return (
    <Show when={!model.content.isContentCollapsed}>
      <Switch
        fallback={
          <div
            ref={(element) =>
              bindElement(element, () => model.viewport.attachBodyScroll)
            }
            class="git-diff-body-scroll"
            data-wrap-code={wrapSourceCodeKey.value ? '' : undefined}
            data-diff-side={
              model.meta.change.new_file
                ? 'new'
                : model.meta.change.deleted_file
                  ? 'old'
                  : undefined
            }
            onScroll={({ currentTarget }) => {
              model.viewport.horizontalScroll = currentTarget.scrollLeft;
              currentTarget.style.setProperty(
                '--diff-scroll-offset',
                `${currentTarget.scrollLeft}px`,
              );
            }}
            style={
              {
                '--diff-code-font-size': `${codeFontSizeKey.value}px`,
              } as JSX.CSSProperties
            }
          >
            <div
              class="git-diff-body-inner"
              data-diff-notice={
                model.content.showTooLargeBanner ||
                model.meta.isDiffContentHidden
                  ? ''
                  : undefined
              }
              style={
                model.meta.reservedBodyMinHeight
                  ? {
                      'min-height': styleSize(model.meta.reservedBodyMinHeight),
                    }
                  : undefined
              }
            >
              {renderDiffContent(model)}
            </div>
          </div>
        }
      >
        <Match when={model.images}>
          {(images) => <DiffImages images={images()} />}
        </Match>
        <Match
          when={
            model.parent.sideBySide &&
            !model.meta.isDiffContentHidden &&
            model.content.parsed?.hunks.length
          }
        >
          <SplitDiffBody model={model} />
        </Match>
      </Switch>
    </Show>
  );
};

const renderDiffContent = (model: FileGitDiff) => {
  if (model.meta.change.localPreview) {
    const message =
      model.meta.change.localPreview === 'loading'
        ? 'diff.loadingDiff'
        : model.meta.change.localPreview === 'conflict'
          ? 'localCopies.conflictPreview'
          : (`localCopies.file.${model.meta.change.localPreview}` as const);
    return <p class="p-3.5 text-fg-muted text-sm">{t(message)}</p>;
  }
  if (model.content.showTooLargeBanner || model.meta.isDiffContentHidden) {
    return (
      <DiffFileCollapseBanner
        change={model.meta.change}
        manual={model.meta.isManualPatch}
        blocked={model.content.expansionBlocked}
        error={model.content.collapsedExpandError}
        isLoading={model.content.isLoadingCollapsedExpand}
        onCancel={model.content.cancelExpansion}
        onExpand={() => {
          void model.content.expandCollapsedFile(true);
        }}
      />
    );
  }
  const { parsed } = model.content;
  if (parsed && model.rows.baseVirtualRows.length > 0) {
    return (
      <DiffSyntaxHighlightProvider highlighting={model.highlighting}>
        <DiffBody fileGitDiff={model} />
      </DiffSyntaxHighlightProvider>
    );
  }
  if (model.meta.isLazyCollapsed && !parsed) {
    return (
      <div class="flex items-center gap-3 p-3.5 text-[13px] text-slate-500">
        <span>
          {model.content.collapsedExpandError
            ? t('diff.couldNotLoadDiff', {
                v1: model.content.collapsedExpandError,
              })
            : t('diff.loadingDiff')}
        </span>
        {model.content.collapsedExpandError && (
          <button
            type="button"
            class="cursor-pointer rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 text-xs hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            disabled={model.content.isLoadingCollapsedExpand}
            onClick={() => void model.content.expandCollapsedFile()}
          >
            {t('common.retry')}
          </button>
        )}
      </div>
    );
  }
  return (
    <div class="p-3.5 text-[13px] text-slate-500">
      {model.content.isResolvingDiff || model.content.isLoadingCollapsedExpand
        ? t('diff.loadingDiff')
        : t('diff.noDiffForThisFile')}
    </div>
  );
};
