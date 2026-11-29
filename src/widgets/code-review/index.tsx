import { withPropsViewModel } from 'mobx-view-model-react';
import type { ReactNode } from 'react';
import type { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import type { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import { ChangesFileTree } from '@/shared/ui/changes-file-tree';
import { ChangesFileGroupingToggle } from '@/shared/ui/changes-file-tree/grouping-toggle';
import { GitDiff } from '@/shared/ui/git-diff';
import { DiffSearchProvider } from '@/shared/ui/git-diff/components/diff-search';
import type { GitDiffProps } from '@/shared/ui/git-diff/model/git-diff-vm';
import { ReviewFileButton } from '@/shared/ui/review-file-button';
import type { ReviewedFiles } from '@/shared/ui/review-file-button/model';
import type { AutoReviewMode } from './auto-review-mode';
import { AutoReviewToggle } from './auto-review-toggle';
import { CodeReviewVM } from './model';

export { AutoReviewMode } from './auto-review-mode';

type ReviewData = Pick<GitDiffProps, 'changes' | 'discussions'>;
export type CodeReviewDiff = Omit<
  GitDiffProps,
  | 'activeFile'
  | 'onActiveFileChange'
  | 'renderFileAction'
  | 'onAutoReviewFile'
  | 'hiddenFileKeys'
>;

interface FileReview {
  store: ReviewedFiles;
  head: string;
  base: string | null;
  autoReview?: AutoReviewMode;
}

interface Regions {
  tree: ReactNode;
  content: ReactNode;
}

export interface CodeReviewProps {
  revision?: string;
  diff?: CodeReviewDiff;
  treeData?: ReviewData;
  navigation?: ActiveDiffFile;
  onSelectFile?: (fileKey: string) => void;
  onTreeWidthChange?: (width: number) => void;
  fileTreeState?: ReviewFileTreeState;
  treeFooter?: ReactNode;
  status?: ReactNode;
  footer?: ReactNode;
  fileReview?: FileReview;
  layout?: (regions: Regions) => ReactNode;
}

const fileCanAutoMark = (article: HTMLElement) =>
  Boolean(
    article.querySelector(
      '[data-diff-review-toggle][aria-pressed="false"]:enabled:not([aria-busy])',
    ),
  );

export const CodeReview = withPropsViewModel(CodeReviewVM, ({ model }) => {
  const {
    revision,
    diff,
    treeData = diff,
    onSelectFile,
    onTreeWidthChange,
    treeFooter,
    status,
    footer,
    fileReview,
    layout,
  } = model.payload;
  const { navigation } = model;
  const autoReview = fileReview?.autoReview;
  const treeActions = treeData?.changes.length ? (
    <div className="ms-auto flex shrink-0 items-center gap-2">
      <ChangesFileGroupingToggle />
      {autoReview && (
        <AutoReviewToggle
          checked={autoReview.enabled}
          onToggle={autoReview.toggle}
        />
      )}
    </div>
  ) : null;
  const tree = (
    <>
      {treeData && (
        <ChangesFileTree
          {...treeData}
          activeFile={navigation.activeFile}
          onSelectFile={onSelectFile ?? navigation.jumpToFile}
          headerAction={treeActions}
          hiddenCategories={model.hiddenCategories}
          onToggleCategory={model.fileTreeState.toggleCategory}
          onNaturalWidthChange={onTreeWidthChange}
          treeState={model.fileTreeState}
        />
      )}
      {treeFooter}
    </>
  );
  const content = (
    <>
      {status}
      {diff && (
        <GitDiff
          key={revision}
          {...diff}
          hiddenFileKeys={model.hiddenFileKeys}
          activeFile={navigation.activeFile}
          onActiveFileChange={navigation.selectActiveFile}
          renderFileAction={
            fileReview &&
            ((change, onReviewedChange) => (
              <ReviewFileButton
                review={fileReview.store}
                change={change}
                head={fileReview.head}
                base={fileReview.base}
                onReviewedChange={onReviewedChange}
              />
            ))
          }
          onAutoReviewFile={
            fileReview && autoReview?.enabled
              ? (change, article) => {
                  if (
                    !fileReview.head ||
                    !fileReview.store.isReady ||
                    !fileCanAutoMark(article)
                  )
                    return false;
                  fileReview.store.setReviewed(
                    change,
                    fileReview.head,
                    fileReview.base,
                    true,
                  );
                  return true;
                }
              : undefined
          }
        />
      )}
      {footer}
    </>
  );

  return (
    <DiffSearchProvider findBarVisibility="toggle">
      {layout ? (
        layout({ tree, content })
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div className="min-w-0 self-start lg:sticky lg:top-4">{tree}</div>
          <div className="grid min-w-0 gap-4">{content}</div>
        </div>
      )}
    </DiffSearchProvider>
  );
});
