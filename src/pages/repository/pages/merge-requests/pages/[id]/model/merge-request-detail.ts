import { actionBound, compareShallow, computed, reaction } from 'mobx';
import { createRef } from 'yummies/mobx';
import { invalidateProjectMergeRequests } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import { filterDiscussionsForActivity } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { parseMergeRequestLocation } from '@/shared/lib/gitlab/links/merge-request';
import { matchGitlabProject } from '@/shared/lib/gitlab/links/project';
import { VM } from '@/shared/lib/view-models/vm';
import { MrFilesPane } from '@/shared/ui/review-workspace/model/files-pane';
import { MobileFilesPane } from '@/shared/ui/review-workspace/model/mobile-files-pane';
import { AutoReviewMode } from '@/widgets/code-review';
import { MrCommits } from './changes/mr-commits';
import type { MergeRequestPageVM } from './index';
import { MrMerge } from './merge/mr-merge';
import { MrMetadataEditor } from './metadata/editor';
import { MergeRequestPipelines } from './pipelines/merge-request-pipelines';

export class MergeRequestDetailVM extends VM<EmptyObject, MergeRequestPageVM> {
  readonly pipelines = new MergeRequestPipelines({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    projectPath: () => this.markdownScope.projectPath,
    target: () => {
      const projectId = this.markdownScope.projectId;
      const mr = this.parentViewModel.mrInfo.mergeRequestDetail;
      return projectId > 0 && mr ? { projectId, mr } : null;
    },
  });
  readonly metadata = new MrMetadataEditor({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    target: () => {
      const { projectId, projectPath } = this.markdownScope;
      const mr = this.parentViewModel.mrInfo.mergeRequestDetail;
      return projectId > 0 && projectPath && mr
        ? { projectId, projectPath, mr }
        : null;
    },
    refresh: async () => {
      const page = this.parentViewModel;
      const { projectId, connection } = this.markdownScope;
      if (connection && projectId > 0) {
        void invalidateProjectMergeRequests(connection, projectId);
      }
      await page.mrInfo.refreshMetadata();
    },
  });
  readonly fileNavigation = new ActiveDiffFile();
  readonly commits = new MrCommits(
    this.parentViewModel.globals,
    this.unmountSignal,
    () => ({
      projectId: this.parentViewModel.projectId,
      iid: this.parentViewModel.mergeRequestIid,
    }),
  );
  readonly merge = new MrMerge(this.parentViewModel.mrInfo, this.unmountSignal);
  readonly closeMrDialog = createRef<HTMLDialogElement>();
  readonly commitPicker = createRef<HTMLDetailsElement>();
  readonly reviewSession =
    this.parentViewModel.globals.navigation.mergeRequests.reviewSession(
      this.parentViewModel.globals.navigation.mergeRequests.activeItemId,
    );

  @actionBound attachReviewWorkspace(element: HTMLDivElement | null) {
    this.mobileFiles.attach(element);
    this.reviewSession.scroll.attach(
      element,
      !this.parentViewModel.globals.query.data.file,
    );
  }

  get overviewPanel() {
    return this.reviewSession.overviewPanel;
  }
  readonly mobileFiles = new MobileFilesPane();
  readonly filesPane = new MrFilesPane(this.reviewSession);
  readonly autoReview = new AutoReviewMode(this.reviewSession.autoReview);
  private scrollFrame = 0;

  @actionBound
  selectFile(fileKey: string) {
    if (!this.mobileFiles.isOpen) {
      this.fileNavigation.jumpToFile(fileKey);
      return;
    }
    this.mobileFiles.close();
    this.scheduleScroll(() => this.fileNavigation.jumpToFile(fileKey));
  }

  @actionBound
  selectCommit(commit: string | null) {
    if (this.commitPicker.current) this.commitPicker.current.open = false;
    this.parentViewModel.globals.query.update(
      { view: null, file: null, commit },
      false,
    );
    this.revealChanges();
  }

  @actionBound
  selectVersion(version: number | null) {
    if (this.commitPicker.current) this.commitPicker.current.open = false;
    this.parentViewModel.globals.query.update(
      { view: null, file: null, commit: null, version },
      false,
    );
    this.revealChanges();
  }

  private revealChanges() {
    this.mobileFiles.close();
    this.scheduleScroll(() =>
      document.getElementById('mr-files-heading')?.scrollIntoView(),
    );
  }

  private scheduleScroll(scroll: () => void) {
    cancelAnimationFrame(this.scrollFrame);
    this.scrollFrame = requestAnimationFrame(scroll);
  }

  @actionBound
  setOverviewPanel(panel: MergeRequestDetailVM['overviewPanel']) {
    this.reviewSession.overviewPanel = panel;
    if (panel === 'commits') this.commits.load();
  }

  @computed
  get noteActions() {
    const info = this.parentViewModel.mrInfo;
    return {
      currentUserId: info.currentUserId,
      onUpdateDiscussionNote: info.updateDiscussionNote,
      onDeleteDiscussionNote: info.deleteDiscussionNote,
      updatingNoteKey: info.updatingNoteKey || null,
      deletingNoteKey: info.deletingNoteKey || null,
      updateNoteError: info.updateNoteError || null,
      deleteNoteErrorKey: info.deleteNoteErrorKey || null,
      deleteNoteError: info.deleteNoteError || null,
      onClearUpdateNoteError: info.clearUpdateNoteError,
      onClearDeleteNoteError: info.clearDeleteNoteError,
    };
  }

  @computed
  get activityDiscussions() {
    return filterDiscussionsForActivity(
      this.parentViewModel.mrInfo.detailView?.discussions ?? [],
    );
  }

  @computed
  get markdownScope() {
    const page = this.parentViewModel;
    const project = page.project;
    const connection = this.globals.stores.settings.activeConnection;
    const mrUrl = page.mrInfo.mergeRequestDetail?.web_url;
    const mrLocation =
      !project && mrUrl ? parseMergeRequestLocation(mrUrl) : undefined;
    const mrProject =
      connection && mrLocation
        ? matchGitlabProject(mrLocation, connection.gitlabUrl)
        : undefined;
    return {
      projectId: project?.id ?? page.projectId ?? 0,
      projectPath: project?.path_with_namespace ?? mrProject?.projectPath ?? '',
      connection,
    };
  }

  willMount() {
    const info = this.parentViewModel.mrInfo;
    reaction(
      () => {
        const { file } = this.parentViewModel.globals.query.data;
        const detail = info.detailView;
        const changes = this.commits.selectedId
          ? this.commits.changes
          : detail?.changes;
        return file
          ? changes?.find(
              (item) =>
                (item.deleted_file ? item.old_path : item.new_path) === file,
            )
          : undefined;
      },
      (change) => {
        if (change) {
          this.scheduleScroll(() =>
            this.fileNavigation.jumpToFile(
              getDiffFileKey(change.old_path, change.new_path),
            ),
          );
        }
      },
      {
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
    reaction(
      () =>
        [
          this.commits.selectedId,
          this.commits.selectedId
            ? this.commits.changes
            : info.gitDiff.displayChanges,
          info.gitDiff.revision,
        ] as const,
      ([, changes]) => this.fileNavigation.track(changes ?? []),
      {
        fireImmediately: true,
        signal: this.unmountSignal,
        equals: compareShallow,
      },
    );
  }

  didUnmount() {
    cancelAnimationFrame(this.scrollFrame);
    this.fileNavigation.dispose();
  }

  @actionBound
  showCloseMrDialog() {
    this.closeMrDialog.current?.showModal();
  }

  @actionBound
  dismissCloseMrDialog() {
    this.closeMrDialog.current?.close();
  }

  @actionBound
  confirmCloseMr() {
    this.dismissCloseMrDialog();
    void this.parentViewModel.mrInfo.close();
  }
}
