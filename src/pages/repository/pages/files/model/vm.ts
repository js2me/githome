import { actionBound, computed, observable, reaction } from 'mobx';
import type { ViewModelParams } from 'mobx-view-model';
import { createRef } from 'yummies/mobx';
import type { Workspace } from '@/features/workspace-navigation';
import { WorkspaceVM } from '@/features/workspace-navigation';
import type { ForgeSession } from '@/shared/api/forge/adapter';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { parseBlobLineRange } from '@/shared/lib/gitlab/links/blob';
import { t } from '@/shared/lib/i18n';
import { isImagePath } from '@/shared/lib/image-path';
import { onAppBack } from '@/shared/lib/navigation/app-back';
import { githubCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import type { RepositoryPageVM } from '../../../model/vm';
import type { FileSearchTarget } from './files/file-find';
import { fileProviderUrl } from './files/file-link';
import { isMarkdownPath } from './files/repository-tree-utils';
import {
  FilesPageQuerySync,
  type FilesQueryData,
} from './files-page-query-sync';
import { RepositoryCommitsModel } from './repository-commits';
import { RepositoryFilesSearchModel } from './repository-files-search';
import { RepositoryTreeModel } from './repository-tree';
import { MrSourceComments } from './review/mr-source-comments';
import { FileSourceAi } from './review/source-ai';
import { githubFilesSource } from './sources/github';
import { gitlabFilesSource } from './sources/gitlab';
import { createFilesQuery } from './sources/queries';

interface FilesPagePayload {
  github?: { session: ForgeSession; repository: string };
}

export class FilesPageVM extends WorkspaceVM<
  FilesPagePayload,
  RepositoryPageVM
> {
  treeModel;
  commitsModel;
  searchModel;
  fileContentQuery;
  branchesQuery;
  querySync;
  readonly mrComments?: MrSourceComments;
  readonly defaultBranchQuery;
  readonly sourceAi: FileSourceAi;
  readonly clipboard = new ClipboardFeedback(this.unmountSignal);

  @observable accessor selectedBranch: string | null = null;
  @observable accessor isBranchPickerOpen = false;
  @observable accessor isCommitPickerOpen = false;
  @observable accessor showMarkdownSource = false;
  @observable accessor isBrowsingFiles = false;

  @observable accessor imageUrl: string | null = null;

  readonly fileViewerContent = createRef<HTMLDivElement>();
  readonly filesSection = createRef<HTMLElement>();
  readonly backToFilesButton = createRef<HTMLButtonElement>();
  readonly fileActionsMenu = createRef<HTMLDetailsElement>();
  readonly fileActionsTrigger = createRef<HTMLElement>();
  readonly getFileViewerContent = () => this.fileViewerContent.current;
  readonly closeFileActions = () => {
    this.fileActionsTrigger.current?.focus({ preventScroll: true });
    if (this.fileActionsMenu.current) this.fileActionsMenu.current.open = false;
  };
  private linkedLineFrame = 0;
  private mobilePaneFrame = 0;
  private browseScrollTop = 0;
  readonly focusLinkedLine = (line: HTMLDivElement | null) => {
    cancelAnimationFrame(this.linkedLineFrame);
    if (!line) return;
    this.linkedLineFrame = requestAnimationFrame(() => {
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
    this.commitsModel = new RepositoryCommitsModel({
      ...options,
      branchRef: () => this.branchRef,
    });

    this.treeModel = new RepositoryTreeModel({
      ...options,
      ref: () => this.ref,
    });

    this.searchModel = new RepositoryFilesSearchModel({
      ...options,
      ref: (mode) =>
        mode === 'content' && this.source?.contentSearchUsesDefaultBranch
          ? this.defaultBranch
          : this.ref,
      getLoadedFiles: () => this.treeModel.loadedBlobItems,
      onSelectFile: this.openFile,
      onSelectContent: () => {
        if (this.source?.contentSearchUsesDefaultBranch && this.defaultBranch) {
          this.selectBranch(this.defaultBranch);
        }
      },
    });

    this.branchesQuery = createFilesQuery(
      options,
      'branches',
      () => [],
      (source, _args, signal) => source.loadBranches(signal),
    );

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
    reaction(
      () => [this.source, this.ref, this.selectedFilePath],
      () => {
        this.clipboard.reset();
        this.showMarkdownSource = false;
        if (this.fileActionsMenu.current)
          this.fileActionsMenu.current.open = false;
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
      () =>
        this.payload.github
          ? globals.routes.forgeRepository.isOpened &&
            globals.query.data.view === 'files'
          : globals.routes.files.isOpened,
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
        this.searchModel.close();
        this.searchModel.setSearchQuery('');
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  willMount() {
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
    return (
      (this.payload.github
        ? this.defaultBranchQuery.data
        : this.project?.default_branch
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

  fileUrl(line?: number, ref = this.ref) {
    const { repositoryUrl, selectedFilePath } = this;
    return repositoryUrl && ref && selectedFilePath
      ? fileProviderUrl(
          repositoryUrl,
          this.provider,
          ref,
          selectedFilePath,
          line,
        )
      : undefined;
  }

  @actionBound
  toggleMarkdownSource() {
    this.showMarkdownSource = !this.showMarkdownSource;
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
  get repositoryErrorMessage() {
    return this.defaultBranchQuery.error?.message ?? null;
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
    return this.branchesQuery.isLoading || this.branchesQuery.isFetching;
  }

  @computed
  get branchesErrorMessage() {
    const error = this.branchesQuery.error;
    if (!error) {
      return null;
    }

    return error instanceof Error
      ? error.message
      : t('files.couldNotLoadBranches');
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
    return this.fileContentQuery.isLoading || this.fileContentQuery.isFetching;
  }

  @computed
  get fileContentErrorMessage() {
    const error = this.fileContentQuery.error;
    if (!error) {
      return null;
    }

    return error instanceof Error
      ? error.message
      : t('files.couldNotLoadTheFileContents');
  }

  @computed
  get fileContent() {
    return this.fileContentQuery.data?.content ?? null;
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
  get isMarkdownFile() {
    const path = this.selectedFilePath;
    return path ? isMarkdownPath(path) : false;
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
