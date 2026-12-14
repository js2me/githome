import { withPropsViewModel } from 'mobx-view-model-react';
import { ChangesFileTree } from '@/shared/ui/changes-file-tree/ui';
import { ChangesFileGroupingToggle } from '@/shared/ui/changes-file-tree/ui/components/grouping-toggle';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { DiffSearchProvider } from '@/shared/ui/git-diff/ui/components/diff-search/diff-search-provider';
import { CodeReviewVM } from '../model/vm';
import { AutoReviewToggle } from './components/auto-review-toggle';

export const CodeReview = withPropsViewModel(CodeReviewVM, ({ model }) => {
  const {
    revision,
    diff,
    treeData = diff,
    onSelectFile,
    onTreeWidthChange,
    treeNaturalWidthLimit,
    treeHeaderAction,
    treeFooter,
    status,
    footer,
    inlineSearchOnTouch,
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
      {(treeData?.changes.length || treeHeaderAction) && (
        <ChangesFileTree
          changes={treeData?.changes ?? []}
          hideCount={!treeData}
          discussionIndex={model.treeDiscussionIndex}
          naturalWidthLimit={treeNaturalWidthLimit}
          activeFile={navigation.activeFile}
          onSelectFile={
            onSelectFile
              ? (key) => onSelectFile(key, navigation.jumpToFile)
              : navigation.jumpToFile
          }
          headerAction={
            <>
              {treeHeaderAction}
              {treeActions}
            </>
          }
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
          discussionIndex={model.diffDiscussionIndex}
          hiddenFileKeys={model.hiddenFileKeys}
          activeFile={navigation.activeFile}
          onActiveFileChange={navigation.selectActiveFile}
          fileReview={fileReview}
          autoReviewEnabled={autoReview?.enabled}
        />
      )}
      {footer}
    </>
  );

  return (
    <DiffSearchProvider inlineOnTouch={inlineSearchOnTouch}>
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
