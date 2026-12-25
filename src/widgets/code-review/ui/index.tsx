import { useCreateViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js';
import { ChangesFileTree } from '@/shared/ui/changes-file-tree/ui';
import { ChangesFileGroupingToggle } from '@/shared/ui/changes-file-tree/ui/components/grouping-toggle';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { DiffSearchProvider } from '@/shared/ui/git-diff/ui/components/diff-search/diff-search-provider';
import { CodeReviewVM } from '../model/vm';
import { AutoReviewToggle } from './components/auto-review-toggle';
export const CodeReview = (props: CodeReviewVM['payload']) => {
  const model = useCreateViewModel(CodeReviewVM, () => ({
    navigation: props.navigation,
    fileTreeState: props.fileTreeState,
    diff: props.diff,
    treeData: props.treeData,
  }));
  const treeData = () => props.treeData ?? props.diff;
  // Query observers publish metadata and the matching patch separately.
  // Commit only the settled revision, after scroll anchors have been captured.
  const [revision, setRevision] = createSignal(props.revision);
  createEffect(() => {
    const next = props.revision;
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });
    queueMicrotask(() => {
      if (!cancelled) setRevision(next);
    });
  });

  const treeActions = (
    <Show when={treeData()?.changes.length}>
      <div class="ms-auto flex shrink-0 items-center gap-2">
        <ChangesFileGroupingToggle />
        {props.fileReview?.autoReview && (
          <AutoReviewToggle
            checked={props.fileReview.autoReview.enabled}
            onToggle={props.fileReview.autoReview.toggle}
          />
        )}
      </div>
    </Show>
  );
  const tree = (
    <>
      {(treeData()?.changes.length || props.treeHeaderAction) && (
        <ChangesFileTree
          changes={treeData()?.changes ?? []}
          hideCount={!treeData()}
          discussionIndex={model.treeDiscussionIndex}
          naturalWidthLimit={props.treeNaturalWidthLimit}
          activeFile={model.navigation.activeFile}
          onSelectFile={
            props.onSelectFile
              ? (key) => props.onSelectFile?.(key, model.navigation.jumpToFile)
              : model.navigation.jumpToFile
          }
          headerAction={
            <>
              {props.treeHeaderAction}
              {treeActions}
            </>
          }
          hiddenCategories={model.hiddenCategories}
          onToggleCategory={model.fileTreeState.toggleCategory}
          onNaturalWidthChange={props.onTreeWidthChange}
          treeState={model.fileTreeState}
        />
      )}
      {props.treeFooter}
    </>
  );
  const content = () => (
    <>
      {props.status}
      <Show when={props.diff}>
        <For each={[revision()]}>
          {() => (
            <GitDiff
              {...props.diff!}
              discussionIndex={model.diffDiscussionIndex}
              hiddenFileKeys={model.hiddenFileKeys}
              activeFile={model.navigation.activeFile}
              onActiveFileChange={model.navigation.selectActiveFile}
              fileReview={props.fileReview}
              autoReviewEnabled={props.fileReview?.autoReview?.enabled}
            />
          )}
        </For>
      </Show>
      {props.footer}
    </>
  );
  return (
    <DiffSearchProvider inlineOnTouch={props.inlineSearchOnTouch}>
      {props.layout ? (
        props.layout({
          tree,
          content: content(),
        })
      ) : (
        <div class="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div class="min-w-0 self-start lg:sticky lg:top-4">{tree}</div>
          <div class="grid min-w-0 gap-4">{content()}</div>
        </div>
      )}
    </DiffSearchProvider>
  );
};
