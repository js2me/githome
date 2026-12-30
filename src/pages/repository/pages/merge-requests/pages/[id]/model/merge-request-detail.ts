import {
  actionBound,
  compareShallow,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { PatchDownload } from '@/features/download-patch/model/download';
import { LocalChanges } from '@/features/local-changes/model/vm';
import { TodoLookup } from '@/features/manage-merge-request/model/todo';
import { createMergeRequestNavItemId } from '@/features/workspace-navigation/model/merge-requests/merge-request-nav';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { GitLabNoteDC, GitLabNotePositionDC } from '@/shared/api/gitlab';
import { invalidateProjectMergeRequests } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import { DiscussionDrafts } from '@/shared/lib/diff/review-session/replies';
import {
  isDiscussionResolved,
  positionMatchesChange,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import {
  type DiscussionChangeEvent,
  getDiscussionChangeEvents,
  parseDiscussionChangeEvent,
} from '@/shared/lib/gitlab/discussions/discussion-change-event';
import { parseMergeRequestLocation } from '@/shared/lib/gitlab/links/merge-request';
import { matchGitlabProject } from '@/shared/lib/gitlab/links/project';
import { t } from '@/shared/lib/i18n';
import { ACCOUNT_QUERY } from '@/shared/lib/navigation/account-location';
import {
  hideResolvedDiscussionThreadsKey,
  reviewOneFileKey,
} from '@/shared/lib/storage';
import { VM } from '@/shared/lib/view-models/vm';
import type { DiffThreadVersionHintInfo } from '@/shared/ui/git-diff/model/discussion-rows';
import { MrFilesPane } from '@/shared/ui/review-workspace/model/files-pane';
import { MobileFilesPane } from '@/shared/ui/review-workspace/model/mobile-files-pane';
import { AutoReviewMode } from '@/widgets/code-review/model/auto-review-mode';
import { ComparePushes } from './changes/compare-pushes';
import { MrCommits } from './changes/mr-commits';
import type { DiscussionScrollTarget } from './changes/reviewed-files/discussion-cursor';
import { MrCodexChat } from './chat/mr-codex-chat';
import { MergeRequestDiscussionDiffs } from './discussions/discussion-diffs';
import { FollowUpActions } from './discussions/follow-up/actions';
import {
  captureDecision,
  type DecisionKind,
  type ReviewDecision,
} from './draft-review/decision';
import { MrMerge } from './merge/mr-merge';
import { getDiscussionPosition } from './merge-request-discussions';
import { MrMetadataEditor } from './metadata/editor';
import { MrRelated } from './metadata/relations/related';
import { MergeRequestPipelines } from './pipelines/merge-request-pipelines';
import { connectReviewShortcuts } from './review-shortcuts';
import { MergeRequestSuggestions } from './suggestions/suggestions';
import type { MergeRequestPageVM } from './vm';

export class MergeRequestDetailVM extends VM<EmptyObject, MergeRequestPageVM> {
  @computed get timeScope() {
    const info = this.parentViewModel.mrInfo;
    const context = info.mergeContext;
    const request = info.mergeRequestDetail;
    if (
      !context ||
      !request ||
      (context.connection.provider &&
        context.connection.provider !== 'gitlab') ||
      request.project_id !== context.project.id ||
      request.iid !== context.mergeRequestIid
    )
      return undefined;
    return { ...context, request };
  }
  @observable accessor timeOpen = false;
  @actionBound openTime() {
    if (this.timeScope) this.timeOpen = true;
  }
  @actionBound closeTime() {
    this.timeOpen = false;
  }
  readonly pipelines = new MergeRequestPipelines({
    globals: this.parentViewModel.globals,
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
  @observable accessor singleFile = reviewOneFileKey.value === true;
  readonly fileNavigation = new ActiveDiffFile(
    () =>
      this.singleFile && !this.commits.selectedId && !this.localChanges.active,
  );
  @actionBound toggleSingleFile() {
    reviewOneFileKey.value = !this.singleFile;
  }
  readonly commits = new MrCommits(
    this.parentViewModel.globals,
    this.unmountSignal,
    () => ({
      projectId: this.parentViewModel.projectId,
      iid: this.parentViewModel.mergeRequestIid,
      sourceProjectId:
        this.parentViewModel.mrInfo.mergeRequestDetail?.source_project_id,
    }),
  );
  readonly merge = new MrMerge(this.parentViewModel.mrInfo, this.unmountSignal);
  readonly related = new MrRelated(
    this.parentViewModel.mrInfo,
    this.unmountSignal,
  );
  readonly suggestions = new MergeRequestSuggestions(this);
  readonly followUp = new FollowUpActions(this);
  readonly comparisonPicker = new ComparePushes(this);
  readonly patches = new PatchDownload(() => {
    const info = this.parentViewModel.mrInfo;
    const scope = info.mergeContext;
    const mr = info.mergeRequestDetail;
    const diff = info.gitDiff;
    const pair = diff.comparison;
    const version = pair?.toId ?? diff.selectedVersion?.id;
    if (
      !scope ||
      !mr ||
      mr.project_id !== scope.project.id ||
      mr.iid !== scope.mergeRequestIid ||
      this.localChanges.active ||
      this.commits.selectedId ||
      !diff.revision ||
      diff.showingPreviousDiff ||
      (diff.comparing && !pair) ||
      (diff.requiresLatestVersion && !version)
    )
      return;
    return {
      connection: scope.connection,
      projectPath: scope.project.path_with_namespace,
      target: {
        kind: 'mr',
        projectId: scope.project.id,
        iid: mr.iid,
        version,
        from: pair?.from,
        revision: diff.revision,
      },
    };
  }, this.unmountSignal);
  readonly todo = new TodoLookup(() => {
    const info = this.parentViewModel.mrInfo;
    const target = info.mergeContext;
    const request = info.mergeRequestDetail;
    const userId = info.currentUserId;
    if (
      !userId ||
      info.currentUserQuery.error ||
      !target ||
      !request?.id ||
      request.project_id !== target.project.id ||
      request.iid !== target.mergeRequestIid ||
      (target.connection.provider && target.connection.provider !== 'gitlab')
    )
      return;
    return {
      connection: target.connection,
      projectId: target.project.id,
      projectPath: target.project.path_with_namespace,
      iid: request.iid,
      mergeRequestId: request.id,
      userId,
    };
  }, this.unmountSignal);
  @observableRef accessor replacingApproval: ReviewDecision | undefined;
  readonly closeMrDialog = createRef<HTMLDialogElement>();
  readonly commitPicker = createRef<HTMLDetailsElement>();
  readonly commitsPanel = createRef<HTMLDivElement>();
  readonly discussionPanel = createRef<HTMLDivElement>();
  private readonly reviewTabId =
    this.parentViewModel.globals.navigation.mergeRequests.activeItemId;
  readonly reviewSession =
    this.parentViewModel.globals.navigation.mergeRequests.reviewSession(
      this.reviewTabId,
    );
  @computed get commentDrafts() {
    const { projectId, mergeRequestIid } = this.parentViewModel;
    const connection = this.globals.stores.settings.activeConnection;
    // During a tab switch the router can already point at the next MR
    // while this editor is still mounted. Never re-key the outgoing tab's
    // private drafts to that route. Credential rotation within the same
    // tab still invalidates the old author's input.
    if (
      !connection ||
      !projectId ||
      !mergeRequestIid ||
      (this.reviewTabId &&
        this.reviewTabId !==
          createMergeRequestNavItemId({
            connectionId: connection.id,
            projectId,
            mergeRequestIid,
          }))
    )
      return new DiscussionDrafts();
    return this.reviewSession.commentDrafts(
      JSON.stringify(
        mergeRequestDetailKey(connection, projectId, mergeRequestIid),
      ),
    );
  }
  readonly localChanges = new LocalChanges(
    () => {
      const { project, mrInfo } = this.parentViewModel;
      const connection = this.globals.stores.settings.activeConnection;
      const request = mrInfo.mergeRequestDetail;
      return project && connection && request
        ? { project, connection, request }
        : null;
    },
    this.reviewSession,
    this.unmountSignal,
  );
  readonly chat = new MrCodexChat(this);
  readonly discussionDiffs = new MergeRequestDiscussionDiffs({
    gitDiff: this.parentViewModel.mrInfo.gitDiff,
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { selectedProject, mergeRequestIid } = this.parentViewModel;
      return selectedProject && mergeRequestIid !== null
        ? { project: selectedProject, mergeRequestIid }
        : false;
    },
    getMergeRequestDetail: () => this.parentViewModel.mrInfo.mergeRequestDetail,
    getPositions: () =>
      this.overviewPanel === 'discussion'
        ? this.visibleActivityDiscussions.flatMap((discussion) => {
            const position = getDiscussionPosition(discussion);
            return position ? [position] : [];
          })
        : [],
  });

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
  private discussionScrollPending = false;
  @observableRef accessor discussionScrollTarget:
    | DiscussionScrollTarget
    | undefined = undefined;

  @actionBound
  async replyToDiscussion(discussionId: string, body: string) {
    const { mrInfo } = this.parentViewModel;
    const reviewMode = mrInfo.reviewedFiles.syncSignal;
    const detail =
      this.autoReview.enabled && !mrInfo.gitDiff.readOnlyRows
        ? mrInfo.detailView
        : null;
    const discussion = detail?.discussions?.find(
      ({ id }) => id === discussionId,
    );
    const position = discussion && getDiscussionPosition(discussion);
    const change =
      position &&
      (detail?.changes.find(
        ({ old_path, new_path }) =>
          old_path === position.old_path && new_path === position.new_path,
      ) ??
        detail?.changes.find((file) => positionMatchesChange(position, file)));
    const posted = await mrInfo.replyToDiscussionAndReopen(discussionId, body);
    if (
      posted &&
      change &&
      detail?.headRef &&
      !this.unmountSignal.aborted &&
      mrInfo.reviewedFiles.syncSignal === reviewMode
    )
      mrInfo.reviewedFiles.setReviewed(
        change,
        detail.headRef,
        detail.baseRef ?? null,
        false,
      );
    return posted;
  }

  @actionBound
  selectFile(fileKey: string) {
    this.selectDiffFile(fileKey, this.fileNavigation.jumpToFile);
  }

  @actionBound selectDiffFile(fileKey: string, jump: (key: string) => void) {
    if (!this.mobileFiles.isOpen) {
      jump(fileKey);
      return;
    }
    this.mobileFiles.close();
    this.scheduleScroll(() => jump(fileKey));
  }

  @actionBound
  selectCommit(commit: string | null) {
    this.localChanges.deactivate();
    if (this.commitPicker.current) this.commitPicker.current.open = false;
    this.parentViewModel.globals.query.update(
      { view: null, file: null, commit },
      false,
    );
    this.revealChanges();
  }

  @actionBound
  selectVersion(version: number | null) {
    this.localChanges.deactivate();
    if (this.commitPicker.current) this.commitPicker.current.open = false;
    this.parentViewModel.globals.query.update(
      { view: null, file: null, commit: null, fromVersion: null, version },
      false,
    );
    this.revealChanges();
  }

  @actionBound
  comparePushes(fromVersion: number, version: number) {
    this.localChanges.deactivate();
    if (this.commitPicker.current) this.commitPicker.current.open = false;
    this.parentViewModel.globals.query.update(
      { view: null, file: null, commit: null, fromVersion, version },
      false,
    );
    this.revealChanges();
  }

  @actionBound
  toggleWhitespace() {
    const { globals, mrInfo } = this.parentViewModel;
    globals.query.update(
      { w: mrInfo.gitDiff.ignoreWhitespace ? null : '1', file: null },
      false,
    );
  }

  @actionBound
  openDiscussionFile(file: string, version: number | null) {
    this.localChanges.deactivate();
    const { globals } = this.parentViewModel;
    const {
      file: currentFile,
      commit,
      version: currentVersion,
    } = globals.query.data;
    this.mobileFiles.close();

    if (
      currentFile === file &&
      !commit &&
      !this.parentViewModel.mrInfo.gitDiff.comparing &&
      !this.parentViewModel.mrInfo.gitDiff.ignoreWhitespace &&
      (Number(currentVersion) || null) === version
    ) {
      const change = this.parentViewModel.mrInfo.gitDiff.displayChanges?.find(
        (item) => (item.deleted_file ? item.old_path : item.new_path) === file,
      );
      if (change) {
        this.fileNavigation.jumpToFile(
          getDiffFileKey(change.old_path, change.new_path),
        );
        return;
      }
    }

    globals.query.update(
      { view: null, file, commit: null, fromVersion: null, w: null, version },
      false,
    );
    this.revealChanges();
  }

  @computed
  private get discussionChangeEvents() {
    const url = this.parentViewModel.mrInfo.mergeRequestDetail?.web_url;
    const events = new Map<string, DiscussionChangeEvent>();
    for (const discussion of this.activityDiscussions) {
      if (!getDiscussionPosition(discussion)) continue;
      const latest = getDiscussionChangeEvents(discussion.notes, url).at(-1);
      if (latest) events.set(discussion.id, latest);
    }
    return events;
  }

  getThreadVersionHint = (discussionId: string, change: ReviewFileChange) => {
    const event = this.discussionChangeEvents.get(discussionId);
    return event
      ? this.makeVersionHint(
          event,
          change.deleted_file ? change.old_path : change.new_path,
        )
      : undefined;
  };

  getNoteVersionHint = (note: GitLabNoteDC, position: GitLabNotePositionDC) => {
    const event = parseDiscussionChangeEvent(
      note,
      this.parentViewModel.mrInfo.mergeRequestDetail?.web_url,
    );
    return event
      ? this.makeVersionHint(
          event,
          [position.new_path, position.old_path].find(
            (path) => path && path !== '/dev/null',
          ),
        )
      : undefined;
  };

  private makeVersionHint(
    event: DiscussionChangeEvent,
    file?: string | null,
  ): DiffThreadVersionHintInfo {
    const { mergeRequestIid } = this.parentViewModel;
    const { projectId, connection } = this.markdownScope;
    const {
      authorName,
      versionId,
      versionNumber,
      changedAt,
      target,
      versionPath,
    } = event;
    const hint = {
      author: event.author,
      authorName: authorName ?? t('review.unknown'),
      versionNumber,
      changedAt,
      target,
    };
    if (!versionId) return hint;
    if (!projectId || !mergeRequestIid) {
      const mrUrl = this.parentViewModel.mrInfo.mergeRequestDetail?.web_url;
      return mrUrl && versionPath
        ? { ...hint, href: new URL(versionPath, mrUrl).href, external: true }
        : hint;
    }

    // Select the linked version even if GitLab also specifies a comparison base.
    const query = new URLSearchParams({ version: String(versionId) });
    if (connection) query.set(ACCOUNT_QUERY, connection.id);
    if (file) query.set('file', file);
    return {
      ...hint,
      href: `/repository/${projectId}/merge-requests/${mergeRequestIid}?${query}`,
      onOpenVersion: () => {
        if (file) this.openDiscussionFile(file, versionId);
        else this.selectVersion(versionId);
      },
    };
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
    this.discussionScrollPending = panel === 'discussion';
    if (this.discussionScrollPending) {
      this.scrollToDiscussionTarget();
    } else {
      this.discussionScrollTarget = undefined;
    }
    if (panel === 'commits') this.commits.load();
  }

  @computed
  private get canScrollToDiscussion() {
    const info = this.parentViewModel.mrInfo;
    const query = info.mergeRequestDiscussionsQuery;
    return (
      !query.isPending &&
      !query.isFetching &&
      (!query.hasNextPage || Boolean(query.error)) &&
      !info.currentUserQuery.isPending
    );
  }

  private scrollToDiscussionTarget() {
    if (!this.discussionScrollPending || !this.canScrollToDiscussion) return;
    this.discussionScrollPending = false;
    const target =
      this.parentViewModel.mrInfo.reviewedFiles.getDiscussionScrollTarget();
    this.discussionScrollTarget = target;
    if (target) {
      this.scheduleScroll(() => {
        if (this.discussionScrollTarget !== target) return;
        const root = this.discussionPanel.current;
        if (!root) return;

        const { noteId, discussionId } = target;
        const note =
          noteId === undefined
            ? null
            : root.querySelector(`[data-mr-note-id="${noteId}"]`);
        const threadSelector = `[data-mr-discussion-id="${CSS.escape(discussionId)}"]`;
        const anchor = note?.getClientRects().length
          ? note
          : root.querySelector(
              noteId === undefined
                ? threadSelector
                : `${threadSelector}, [data-mr-discussion-stack~="${noteId}"]`,
            );
        anchor?.scrollIntoView({ block: 'start', inline: 'nearest' });
      });
    }
  }

  @actionBound
  toggleMergeCommits() {
    if (this.merge.busy) return;
    this.merge.commitsExpanded = !this.merge.commitsExpanded;
    if (this.merge.commitsExpanded) this.commits.load();
  }

  @actionBound
  showMergeCommits() {
    if (this.merge.busy) return;
    this.merge.closeForCommitReview();
    this.mobileFiles.close();
    this.setOverviewPanel('commits');
    this.scheduleScroll(() => {
      const panel = this.commitsPanel.current;
      panel?.scrollIntoView({ block: 'nearest' });
      panel?.focus({ preventScroll: true });
    });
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
    return this.parentViewModel.mrInfo.mergeRequestDiscussions ?? [];
  }

  @computed
  get visibleActivityDiscussions() {
    const discussions = this.activityDiscussions;
    return hideResolvedDiscussionThreadsKey.value
      ? discussions.filter((discussion) => !isDiscussionResolved(discussion))
      : discussions;
  }

  @computed get sideBySideScope() {
    const { connection, projectId } = this.markdownScope;
    const { mergeRequestIid } = this.parentViewModel;
    return connection && projectId > 0 && mergeRequestIid !== null
      ? (['gitlab', connection.id, projectId, mergeRequestIid] as const)
      : undefined;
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
    this.localChanges.start();
    this.chat.start(this.unmountSignal);
    const info = this.parentViewModel.mrInfo;
    reaction(
      () => reviewOneFileKey.value === true,
      (single) => {
        if (!this.localChanges.active && !this.commits.selectedId) {
          this.fileNavigation.releaseJump();
          this.reviewSession.scroll.preserveBeforeUpdate();
        }
        this.singleFile = single;
      },
      { signal: this.unmountSignal },
    );
    reaction(
      () => this.localChanges.active || !!this.commits.selectedId,
      (other) => {
        info.viewingOtherDiff = other;
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
    connectReviewShortcuts(document, this.unmountSignal, {
      openPipeline: this.pipelines.openPreferred,
      openMerge: () => {
        if (this.merge.canOpenFromShortcut) void this.merge.open();
      },
      setReaction: (name) => void info.reactions.setExclusive(name),
    });
    const openedAt = new Date().toISOString();
    const openedWith = info.reviewedFiles.syncSignal;
    // A timer started in private mode must not publish a mark after opting in.
    reaction(
      () => info.reviewedFiles.syncSignal,
      () => this.autoReview.reset(),
      { signal: this.unmountSignal },
    );
    const visible = observable.box(!document.hidden);
    document.addEventListener(
      'visibilitychange',
      () => visible.set(!document.hidden),
      { signal: this.unmountSignal },
    );
    reaction(
      () =>
        [
          info.reviewedFiles.isReady &&
            !info.mergeRequestDiscussionsQuery.isFetching,
          this.canScrollToDiscussion,
          this.overviewPanel === 'discussion' &&
          !this.mobileFiles.isOpen &&
          visible.get()
            ? info.reviewedFiles.discussionCursor
            : undefined,
        ] as const,
      ([ready, , seen]) => {
        // Pick the target before advancing the read position used by the fallback.
        this.scrollToDiscussionTarget();
        if (ready)
          info.reviewedFiles.saveActivity({ openedAt, seen }, openedWith);
      },
      {
        fireImmediately: true,
        signal: this.unmountSignal,
        equals: compareShallow,
      },
    );
    reaction(
      () => {
        const { file, version, fromVersion, w } =
          this.parentViewModel.globals.query.data;
        const changes = this.commits.selectedId
          ? this.commits.changes
          : info.gitDiff.reviewDiff?.changes;
        const change = file
          ? changes?.find(
              (item) =>
                (item.deleted_file ? item.old_path : item.new_path) === file,
            )
          : undefined;
        return [
          change && getDiffFileKey(change.old_path, change.new_path),
          version,
          fromVersion,
          w,
          this.commits.selectedId,
        ] as const;
      },
      ([fileKey]) => {
        if (fileKey)
          this.scheduleScroll(() => this.fileNavigation.jumpToFile(fileKey));
      },
      {
        fireImmediately: true,
        signal: this.unmountSignal,
        equals: compareShallow,
      },
    );
    reaction(
      () => {
        const commit = this.commits.selectedId;
        const diff = info.gitDiff.reviewDiff;
        const { version } = this.parentViewModel.globals.query.data;
        return [
          commit ? this.commits.changes : diff?.changes,
          commit ?? diff?.revision,
          !commit && !version && info.selectedDiffVersionId === null,
        ] as const;
      },
      ([changes, revision, latest], previous) => {
        if (
          latest &&
          previous?.[2] &&
          revision &&
          previous[1] &&
          revision !== previous[1]
        )
          this.reviewSession.scroll.preserveBeforeUpdate();
        this.fileNavigation.track(changes ?? []);
      },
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
    if (!this.reviewTabId) this.reviewSession.disposeChat();
  }

  @actionBound async startReview(kind: DecisionKind) {
    const info = this.parentViewModel.mrInfo;
    if (
      this.replacingApproval ||
      !(kind === 'approve'
        ? info.canApproveCurrentHead
        : info.canRequestCurrentChanges)
    )
      return;
    const decision = captureDecision(this, kind);
    if (
      !decision ||
      !(await info.draftReview.allowDirectDecision(decision)) ||
      this.unmountSignal.aborted ||
      !decision.current()
    )
      return;
    if (decision.wasApproved) {
      runInAction(() => {
        this.replacingApproval = decision;
      });
      return;
    }
    await decision.apply();
  }

  @actionBound cancelReviewChange() {
    this.replacingApproval = undefined;
  }

  @actionBound async replaceApproval() {
    const decision = this.replacingApproval;
    this.replacingApproval = undefined;
    if (!this.unmountSignal.aborted && decision?.current())
      await decision.apply();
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
