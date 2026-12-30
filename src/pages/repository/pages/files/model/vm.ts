import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  when,
} from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import { createRef } from 'yummies/mobx';
import { PatchDownload } from '@/features/download-patch/model/download';
import { projectResourceLinks } from '@/features/workspace-navigation/model/links/project-resource';
import {
  type Workspace,
  WorkspaceVM,
} from '@/features/workspace-navigation/model/workspace';
import type { ForgeSession } from '@/shared/api/forge/adapter';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { parseBlobLineRange } from '@/shared/lib/gitlab/links/blob';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isImagePath } from '@/shared/lib/image-path';
import { onAppBack } from '@/shared/lib/navigation/app-back';
import { githubCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';
import { githubFilesSource } from '@/shared/lib/repository-files/github';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import {
  createFilesQuery,
  filesQueryStatus,
} from '@/shared/lib/repository-files/queries';
import {
  type FileSearchTarget,
  fileSelection,
} from '@/shared/lib/repository-files/selection';
import type { RepositoryPageVM } from '../../../model/vm';
import {
  fileProviderUrl,
  type SelectedLines,
  selectFileLines,
} from './files/file-link';
import { resolveFileCommit } from './files/permalink';
import {
  FilesPageQuerySync,
  type FilesQueryData,
} from './files-page-query-sync';
import { filePreviewKind } from './previews/kind';
import { RepositoryActivity } from './remote/activity/activity';
import { directoryPermalink } from './remote/folders/permalink';
import { previousFilters } from './remote/history/filters';
import { RepositoryOperations } from './remote/operations';
import { RemoteRepository } from './remote/repository';
import { lfsPointer } from './remote/safety/lfs';
import { RepositoryCommitsModel } from './repository-commits';
import { RepositoryTreeModel } from './repository-tree';
import { MrSourceComments } from './review/mr-source-comments';
import { FileSourceAi } from './review/source-ai';

interface FilesPagePayload {
  github?: { session: ForgeSession; repository: string };
}

export class FilesPageVM extends WorkspaceVM<
  FilesPagePayload,
  RepositoryPageVM
> {
  readonly comparisonPatches = new PatchDownload(() => {
    const patch = this.operations.comparison?.patch;
    const connection = this.connection;
    if (!patch || !connection || patch.signal.aborted) return;
    const { signal, ...refs } = patch;
    return {
      connection,
      projectPath:
        this.operations.comparison?.projects?.to.fullPath ?? this.projectPath,
      target: { kind: 'compare', ...refs },
      signal,
    };
  }, this.unmountSignal);
  readonly operations = new RepositoryOperations(this);
  readonly activity: RepositoryActivity;
  treeModel;
  commitsModel;
  fileContentQuery;
  branchesQuery;
  querySync;
  readonly mrComments?: MrSourceComments;
  readonly defaultBranchQuery;
  readonly sourceAi: FileSourceAi;
  readonly clipboard = new ClipboardFeedback(this.unmountSignal);
  readonly linkClipboard = new ClipboardFeedback(this.unmountSignal);
  readonly directoryClipboard = new ClipboardFeedback(this.unmountSignal);

  @observable accessor selectedBranch: string | null = null;
  @observable accessor isBranchPickerOpen = false;
  @observable accessor isCommitPickerOpen = false;
  @observable accessor showFileSource = false;
  @observableRef accessor selectedLines: SelectedLines | undefined;
  @observable accessor isBrowsingFiles = false;

  @observable accessor imageUrl: string | null = null;

  readonly fileViewerContent = createRef<HTMLDivElement>();
  readonly filesSection = createRef<HTMLElement>();
  readonly backToFilesButton = createRef<HTMLButtonElement>();
  readonly getFileViewerContent = () => this.fileViewerContent.current;
  private linkedLineFrame = 0;
  private mobilePaneFrame = 0;
  private browseScrollTop = 0;
  readonly focusLinkedLine = (line: HTMLDivElement | null) => {
    // Jumping up in the same file can attach the new row before the old
    // row detaches. Only another attachment may replace the pending focus.
    if (!line) return;
    cancelAnimationFrame(this.linkedLineFrame);
    this.linkedLineFrame = requestAnimationFrame(() => {
      if (
        !line.isConnected ||
        this.selectedLines ||
        this.linkedLineRange?.start !== Number(line.dataset.sourceLine)
      )
        return;
      line.scrollIntoView({
        block: 'center',
        inline: 'nearest',
        behavior: 'instant',
      });
      line.focus({ preventScroll: true });
    });
  };

  constructor(
    globals: Workspace,
    params: ViewModelParams<FilesPagePayload, RepositoryPageVM>,
  ) {
    super(globals, params);

    const options = {
      source: () => this.source,
      abortSignal: this.unmountSignal,
    };
    this.defaultBranchQuery = createFilesQuery(
      options,
      'default-branch',
      () => (this.source?.loadDefaultBranch ? [] : null),
      (source, _args, signal) =>
        source.loadDefaultBranch?.(signal) ?? Promise.resolve(null),
    );
    this.branchesQuery = createFilesQuery(
      options,
      'branches',
      () => [],
      (source, _args, signal) => source.loadBranches(signal),
    );
    this.commitsModel = new RepositoryCommitsModel({
      ...options,
      branchRef: () => this.branchRef,
    });

    this.treeModel = new RepositoryTreeModel({
      ...options,
      ref: () => this.ref,
    });

    this.fileContentQuery = createFilesQuery(
      options,
      'file',
      () => {
        const ref = this.ref;
        const path = this.selectedFilePath;
        return ref && path ? [ref, path] : null;
      },
      (source, [ref, path], signal) => source.loadFile(ref, path, signal),
    );

    if (!this.payload.github) this.mrComments = new MrSourceComments(this);
    this.sourceAi = new FileSourceAi(this);
    this.activity = new RepositoryActivity(this);
    reaction(
      () => [this.source, this.ref, this.selectedFilePath],
      () => {
        this.operations.reset();
        this.clipboard.reset();
        this.linkClipboard.reset();
        this.directoryClipboard.reset();
        this.showFileSource = false;
        this.selectedLines = undefined;
      },
      { signal: this.unmountSignal },
    );

    this.querySync = new FilesPageQuerySync(
      globals,
      () => ({
        branch: this.branchRef,
        commit: this.commitsModel.selectedCommitSha,
        file: this.treeModel.selectedFilePath,
      }),
      (data) => this.applyQueryState(data),
      () => this.isFileRouteOpen,
      Boolean(this.payload.github),
      this.unmountSignal,
    );

    reaction(
      () => this.source,
      () => {
        this.isBrowsingFiles = false;
        this.browseScrollTop = 0;
        this.isBranchPickerOpen = false;
        this.isCommitPickerOpen = false;
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  @computed
  get isFileRouteOpen() {
    const { routes, query } = this.globals;
    return this.payload.github
      ? routes.forgeRepository.isOpened && query.data.view === 'files'
      : routes.files.isOpened;
  }

  willMount() {
    if (!this.payload.github) {
      const filter = previousFilters(this.globals);
      if (filter)
        when(
          () => !!(this.isFileRouteOpen && this.connection && this.ref),
          () => {
            queueMicrotask(() => {
              if (
                !this.unmountSignal.aborted &&
                this.isFileRouteOpen &&
                !this.operations.mode
              )
                this.operations.open('history', undefined, undefined, filter);
            });
          },
          { signal: this.unmountSignal },
        );
    }
    document.addEventListener('keydown', this.handleFileKey, {
      signal: this.unmountSignal,
    });
    reaction(
      () => [this.globals.query.data.lines, this.fileContent],
      () => {
        this.selectedLines = undefined;
      },
      { signal: this.unmountSignal },
    );
    const selection = fileSelection(this.globals.query);
    reaction(
      () => {
        const pending = selection.get();
        const github = this.payload.github;
        return pending &&
          this.isFileRouteOpen &&
          this.ref &&
          this.source &&
          pending.path === this.globals.query.data.file &&
          pending.account === (github?.session.id ?? this.connection?.id) &&
          pending.repository === (github?.repository ?? this.projectId)
          ? pending
          : null;
      },
      (pending) => {
        if (!pending) return;
        // Let the tree finish resetting for the incoming branch before
        // applying the search result from the command palette.
        queueMicrotask(() => {
          if (
            this.unmountSignal.aborted ||
            selection.get() !== pending ||
            !this.isFileRouteOpen ||
            this.globals.query.data.file !== pending.path
          )
            return;
          selection.set(null);
          this.openFile(pending.path, pending.target);
        });
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );

    onAppBack(() => {
      if (
        this.isBrowsingFiles ||
        !this.backToFilesButton.current?.getClientRects().length
      )
        return false;
      this.browseFiles();
      return true;
    }, this.unmountSignal);

    reaction(
      () => this.fileImage,
      (image) => {
        if (this.imageUrl) URL.revokeObjectURL(this.imageUrl);
        this.imageUrl = image ? URL.createObjectURL(image) : null;
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  didUnmount() {
    this.operations.reset();
    cancelAnimationFrame(this.linkedLineFrame);
    cancelAnimationFrame(this.mobilePaneFrame);
    if (this.imageUrl) URL.revokeObjectURL(this.imageUrl);
  }

  @actionBound
  openFile(path: string, target?: FileSearchTarget) {
    const fromMobileBrowser =
      (this.isBrowsingFiles || !this.selectedFilePath) &&
      window.matchMedia('(width < 64rem)').matches;
    if (fromMobileBrowser) this.browseScrollTop = window.scrollY;
    this.isBrowsingFiles = false;
    this.treeModel.selectFile(path, target);
    if (!fromMobileBrowser || target) return;
    cancelAnimationFrame(this.mobilePaneFrame);
    this.mobilePaneFrame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      this.backToFilesButton.current?.focus({ preventScroll: true });
    });
  }

  @actionBound
  browseFiles() {
    this.isBrowsingFiles = true;
    cancelAnimationFrame(this.mobilePaneFrame);
    this.mobilePaneFrame = requestAnimationFrame(() => {
      window.scrollTo({ top: this.browseScrollTop, behavior: 'instant' });
      this.filesSection.current
        ?.querySelector<HTMLElement>(
          '.repository-files-tree [aria-current="true"]',
        )
        ?.focus({ preventScroll: true });
    });
  }

  @actionBound
  applyQueryState(data: FilesQueryData) {
    const branch = data.branch || this.defaultBranch;

    this.selectedBranch = branch;

    if (data.commit !== this.commitsModel.selectedCommitSha) {
      this.commitsModel.selectedCommitSha = data.commit;
    }

    if (data.file) {
      if (data.file !== this.treeModel.selectedFilePath) {
        this.isBrowsingFiles = false;
        this.treeModel.selectFile(data.file);
      }
      return;
    }

    if (this.treeModel.selectedFilePath !== null) {
      this.treeModel.clearSelectedFile();
    }
  }

  @computed
  get projectId() {
    return this.payload.github ? null : this.parentViewModel.projectId;
  }

  @computed
  get mergeRequestHref() {
    const { projectId } = this;
    const mergeRequestIid = this.globals.query.data.fromMr;
    if (
      projectId === null ||
      !mergeRequestIid ||
      !/^[1-9]\d*$/.test(mergeRequestIid)
    ) {
      return null;
    }

    return this.globals.routes.mergeRequest.createUrl(
      { projectId: String(projectId), mergeRequestIid },
      {},
      { mergeQuery: false },
    );
  }

  @computed
  get project() {
    return this.payload.github ? null : this.parentViewModel.project;
  }

  @computed
  get defaultBranch() {
    if (this.project?.empty_repo)
      return (
        this.branchesQuery.data?.find((branch) => branch.default)?.name ?? null
      );
    return (
      (this.payload.github
        ? this.defaultBranchQuery.data
        : (this.project?.default_branch ??
          this.branchesQuery.data?.find((branch) => branch.default)?.name)
      )?.trim() || null
    );
  }

  @computed
  get branchRef() {
    return this.selectedBranch ?? this.defaultBranch;
  }

  @computed
  get ref() {
    return this.commitsModel.ref;
  }

  @computed
  get connection() {
    return this.payload.github
      ? null
      : this.globals.stores.settings.activeConnection;
  }

  @computed
  get projectPath() {
    return (
      this.payload.github?.repository ?? this.project?.path_with_namespace ?? ''
    );
  }

  @computed
  get provider() {
    return this.payload.github ? 'github' : 'gitlab';
  }

  @computed
  get repositoryUrl() {
    return this.payload.github
      ? `https://github.com/${this.projectPath.split('/').map(encodeURIComponent).join('/')}`
      : this.project?.web_url;
  }

  @computed
  get sourceConnection() {
    const session = this.payload.github?.session;
    if (!session) return this.connection;
    return this.globals.stores.settings.allConnections.find(
      (item) =>
        item.provider === 'github' &&
        item.id === session.id &&
        item.credentialsRevision === session.credentialsRevision,
    );
  }

  fileUrl(line?: number, ref = this.ref, end?: number) {
    const { repositoryUrl, selectedFilePath } = this;
    return repositoryUrl && ref && selectedFilePath
      ? fileProviderUrl(
          repositoryUrl,
          this.provider,
          ref,
          selectedFilePath,
          line,
          end,
        )
      : undefined;
  }

  @computed get activeLines() {
    return this.selectedLines ?? this.linkedLineRange;
  }

  @actionBound selectLine(line: number, extend: boolean) {
    this.selectedLines = selectFileLines(line, extend, this.activeLines);
  }

  @actionBound private handleFileKey(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      (event.key !== 'Escape' && event.key !== 'y') ||
      !this.isFileRouteOpen ||
      !this.fileViewerContent.current?.getClientRects().length ||
      document.querySelector(
        'dialog[open], [role="dialog"]:not([hidden]), details[open]',
      ) ||
      (event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest('input,textarea,select,[role="textbox"]')))
    )
      return;
    if (event.key === 'Escape' && this.selectedLines) {
      event.preventDefault();
      this.selectedLines = undefined;
    } else if (event.key === 'y' && this.canCopyPermalink) {
      event.preventDefault();
      void this.copyPermalink();
    }
  }

  @computed get canCopyPermalink() {
    return (
      !!this.connection &&
      !!this.fileUrl() &&
      !this.isFileContentLoading &&
      !this.fileContentStatus &&
      this.fileContent !== null
    );
  }

  copyFolderPermalink(folder: RepositoryEntry) {
    return this.directoryClipboard.copy(async () => {
      const { connection, projectId, ref, projectPath, commitsModel } = this;
      if (!connection || !projectId || !ref)
        throw new LocalizedError('files.copyFailed');
      return directoryPermalink(
        new RemoteRepository(connection, projectId, this.unmountSignal),
        projectPath,
        folder,
        ref,
        !commitsModel.selectedCommitSha,
      );
    });
  }

  copyPermalink(lines = this.activeLines) {
    return this.linkClipboard.copy(async () => {
      const { connection, projectId, selectedFilePath, ref, commitsModel } =
        this;
      if (
        !this.canCopyPermalink ||
        !connection ||
        !projectId ||
        !selectedFilePath ||
        !ref
      )
        throw new LocalizedError('files.copyFailed');
      const sha = commitsModel.selectedCommitSha;
      const raw = this.fileContentQuery.data?.commitId;
      const commit =
        sha && isFullCommitSha(sha)
          ? sha
          : raw && isFullCommitSha(raw)
            ? raw
            : await resolveFileCommit(
                new RemoteRepository(connection, projectId, this.unmountSignal),
                selectedFilePath,
                ref,
                this.fileContent,
                this.fileImage,
              );
      const url = this.fileUrl(lines?.start, commit, lines?.end);
      if (!url) throw new LocalizedError('files.copyFailed');
      return url;
    });
  }

  @computed
  get fileViewAction() {
    if (this.isMarkdownFile)
      return t(this.showFileSource ? 'files.showPreview' : 'files.showSource');
    return t(
      this.showFileSource ? 'preview.showPreview' : 'preview.showSource',
    );
  }

  @actionBound
  toggleFileSource() {
    this.selectedLines = undefined;
    this.showFileSource = !this.showFileSource;
  }

  @computed
  get source() {
    const { github } = this.payload;
    if (github) return githubFilesSource(github.session, github.repository);
    const { connection, projectId } = this;
    return connection && projectId !== null
      ? gitlabFilesSource(connection, projectId)
      : null;
  }

  @computed get commitLinks() {
    const { connection, projectId, projectPath } = this;
    return connection && projectId
      ? projectResourceLinks(this.globals, {
          connection,
          projectId,
          projectPath,
        })
      : undefined;
  }

  @computed get branchSettingsHref() {
    const { connection, projectId } = this;
    if (connection && projectId)
      return this.globals.routes.projectSettings.createUrl(
        { projectId: String(projectId) },
        { account: connection.id },
        { mergeQuery: false },
      );
    return undefined;
  }

  commitFilesHref(sha: string) {
    const branch = this.branchRef;
    const { github } = this.payload;
    if (github) {
      return githubCommitFilesHref(
        github.session.id,
        github.repository,
        sha,
        branch,
      );
    }
    const { projectId, connection } = this;
    if (projectId === null || !connection) return undefined;
    return this.globals.routes.files.createUrl(
      { projectId },
      { account: connection.id, branch, commit: sha },
      { mergeQuery: false },
    );
  }

  @computed
  get repositoryStatus() {
    if (this.payload.github)
      return filesQueryStatus(
        this.defaultBranchQuery,
        'files.couldNotLoadBranches',
      );
    const { errorMessage, projectUnavailable } = this.parentViewModel;
    return errorMessage
      ? { message: errorMessage, error: !projectUnavailable }
      : null;
  }

  @computed
  get selectedFilePath() {
    return this.treeModel.selectedFilePath;
  }

  @computed
  get linkedLineRange() {
    const { file, branch, commit, lines } = this.querySync.readQuery();
    if (
      file !== this.selectedFilePath ||
      commit !== this.commitsModel.selectedCommitSha
    )
      return undefined;
    if (!commit && (branch ?? this.defaultBranch) !== this.branchRef)
      return undefined;
    return parseBlobLineRange(lines);
  }

  @computed
  get isBranchesLoading() {
    return this.branchesQuery.isLoading;
  }

  @computed
  get branchesStatus() {
    return filesQueryStatus(this.branchesQuery, 'files.couldNotLoadBranches');
  }

  @computed
  get branchOptions() {
    const branches =
      this.branchesQuery.data?.map((branch) => ({
        ...branch,
        default: branch.default ?? branch.name === this.defaultBranch,
      })) ?? [];

    return branches.sort((left, right) => {
      if (left.default !== right.default) {
        return left.default ? -1 : 1;
      }

      return left.name.localeCompare(right.name);
    });
  }

  @computed
  get isFileContentLoading() {
    return this.fileContentQuery.isLoading;
  }

  @computed
  get fileContentStatus() {
    return filesQueryStatus(
      this.fileContentQuery,
      'files.couldNotLoadTheFileContents',
    );
  }

  @computed
  get fileContent() {
    return this.fileContentQuery.data?.content ?? null;
  }

  @computed
  get lfsFile() {
    return this.provider === 'gitlab' && !this.isImageFile
      ? lfsPointer(this.fileContent)
      : undefined;
  }

  @computed
  get fileImage() {
    return this.fileContentQuery.data?.blob ?? null;
  }

  @computed
  get isImageFile() {
    const path = this.selectedFilePath;
    return path ? isImagePath(path) : false;
  }

  @computed
  get previewKind() {
    const path = this.selectedFilePath;
    const kind = path ? filePreviewKind(path) : undefined;
    return kind === 'markup' && this.payload.github ? undefined : kind;
  }

  @computed get markupSource() {
    const { connection, projectId, projectPath, ref } = this;
    if (
      this.previewKind !== 'markup' ||
      !connection ||
      !projectId ||
      !projectPath ||
      !ref
    )
      return undefined;
    return {
      connection,
      projectId,
      projectPath,
      ref,
      commitId: this.fileContentQuery.data?.commitId,
    };
  }

  @computed
  get isMarkdownFile() {
    return this.previewKind === 'markdown';
  }

  @computed
  get selectedFileName() {
    const path = this.selectedFilePath;
    if (!path) {
      return null;
    }

    return path.split('/').pop() ?? path;
  }

  @actionBound
  toggleBranchPicker() {
    this.isBranchPickerOpen = !this.isBranchPickerOpen;
    if (this.isBranchPickerOpen) {
      this.isCommitPickerOpen = false;
    }
  }

  @actionBound
  closeBranchPicker() {
    this.isBranchPickerOpen = false;
  }

  @actionBound
  selectBranch(branch: string) {
    this.selectedBranch = branch;
    this.isBranchPickerOpen = false;
    this.isCommitPickerOpen = false;
    this.commitsModel.reset();
  }

  @actionBound
  toggleCommitPicker() {
    this.isCommitPickerOpen = !this.isCommitPickerOpen;
    if (this.isCommitPickerOpen) {
      this.isBranchPickerOpen = false;
    }
  }

  @actionBound
  closeCommitPicker() {
    this.isCommitPickerOpen = false;
  }
}
