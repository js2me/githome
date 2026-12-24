import { useCreateViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  For,
  mergeProps,
  onCleanup,
  Show,
} from 'solid-js';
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
  const values = mergeProps(
    {
      get treeData() {
        return props.diff;
      },
    },
    props,
  );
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
    <Show when={values.treeData?.changes.length}>
      <div class="ms-auto flex shrink-0 items-center gap-2">
        <ChangesFileGroupingToggle />
        {values.fileReview?.autoReview && (
          <AutoReviewToggle
            checked={values.fileReview.autoReview.enabled}
            onToggle={values.fileReview.autoReview.toggle}
          />
        )}
      </div>
    </Show>
  );
  const tree = (
    <>
      {(values.treeData?.changes.length || values.treeHeaderAction) && (
        <ChangesFileTree
          changes={values.treeData?.changes ?? []}
          hideCount={!values.treeData}
          discussionIndex={model.treeDiscussionIndex}
          naturalWidthLimit={values.treeNaturalWidthLimit}
          activeFile={model.navigation.activeFile}
          onSelectFile={
            values.onSelectFile
              ? (key) => values.onSelectFile?.(key, model.navigation.jumpToFile)
              : model.navigation.jumpToFile
          }
          headerAction={
            <>
              {values.treeHeaderAction}
              {treeActions}
            </>
          }
          hiddenCategories={model.hiddenCategories}
          onToggleCategory={model.fileTreeState.toggleCategory}
          onNaturalWidthChange={values.onTreeWidthChange}
          treeState={model.fileTreeState}
        />
      )}
      {values.treeFooter}
    </>
  );
  const content = () => (
    <>
      {values.status}
      <Show when={values.diff}>
        <For each={[revision()]}>
          {() => (
            <GitDiff
              {...values.diff!}
              discussionIndex={model.diffDiscussionIndex}
              hiddenFileKeys={model.hiddenFileKeys}
              activeFile={model.navigation.activeFile}
              onActiveFileChange={model.navigation.selectActiveFile}
              fileReview={values.fileReview}
              autoReviewEnabled={values.fileReview?.autoReview?.enabled}
            />
          )}
        </For>
      </Show>
      {values.footer}
    </>
  );
  return (
    <DiffSearchProvider inlineOnTouch={values.inlineSearchOnTouch}>
      {values.layout ? (
        values.layout({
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
