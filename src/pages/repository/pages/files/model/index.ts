import { actionBound, computed, observable, reaction } from 'mobx';
import type { ViewModelParams } from 'mobx-view-model';
import { createRef } from 'yummies/mobx';
import type { Workspace } from '@/features/workspace-navigation';
import { WorkspaceVM } from '@/features/workspace-navigation';
import {
  createProjectBranchesQuery,
  createRepositoryFileContentQuery,
} from '@/shared/api/gitlab/queries/repository';
import { parseBlobLineRange } from '@/shared/lib/gitlab/links/blob';
import { t } from '@/shared/lib/i18n';
import { isImagePath } from '@/shared/lib/image-path';
import type { RepositoryPageVM } from '../../../model/page-vm';
import { isMarkdownPath } from '../lib/repository-tree-utils';
import {
  FilesPageQuerySync,
  type FilesQueryData,
} from './files-page-query-sync';
import { RepositoryCommitsModel } from './repository-commits';
import { RepositoryFilesSearchModel } from './repository-files-search';
import { RepositoryTreeModel } from './repository-tree';
import { MrSourceComments } from './review/mr-source-comments';

export class FilesPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  treeModel;
  commitsModel;
  searchModel;
  fileContentQuery;
  branchesQuery;
  querySync;
  readonly mrComments: MrSourceComments;

  @observable accessor selectedBranch: string | null = null;
  @observable accessor isBranchPickerOpen = false;
  @observable accessor isCommitPickerOpen = false;

  @observable accessor imageUrl: string | null = null;

  readonly fileViewerContent = createRef<HTMLDivElement>();
  readonly getFileViewerContent = () => this.fileViewerContent.current;
  private linkedLineFrame = 0;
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

  private lastProjectId: number | null = null;

  constructor(
    globals: Workspace,
    params: ViewModelParams<{}, RepositoryPageVM>,
  ) {
    super(globals, params);

    this.commitsModel = new RepositoryCommitsModel({
      globals,
      abortSignal: this.unmountSignal,
      projectId: () => this.projectId,
      branchRef: () => this.branchRef,
    });

    this.treeModel = new RepositoryTreeModel({
      globals,
      abortSignal: this.unmountSignal,
      projectId: () => this.projectId,
      ref: () => this.ref,
    });

    this.searchModel = new RepositoryFilesSearchModel({
      globals,
      abortSignal: this.unmountSignal,
      projectId: () => this.projectId,
      ref: () => this.ref,
      getLoadedFiles: () => this.treeModel.loadedBlobItems,
      onSelectFile: this.treeModel.selectFile,
    });

    this.branchesQuery = createProjectBranchesQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const projectId = this.projectId;
        if (projectId === null) {
          return false;
        }

        return { projectId };
      },
    });

    this.fileContentQuery = createRepositoryFileContentQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const projectId = this.projectId;
        const ref = this.ref;
        const filePath = this.treeModel.selectedFilePath;

        if (projectId === null || !ref || !filePath) {
          return false;
        }

        return { projectId, ref, filePath };
      },
    });

    this.mrComments = new MrSourceComments(this);

    this.querySync = new FilesPageQuerySync(
      globals,
      () => ({
        branch: this.branchRef,
        commit: this.commitsModel.selectedCommitSha,
        file: this.treeModel.selectedFilePath,
      }),
      (data) => this.applyQueryState(data),
    );

    reaction(
      () => this.projectId,
      (projectId) => {
        if (projectId === this.lastProjectId) {
          return;
        }

        this.lastProjectId = projectId;
        this.isBranchPickerOpen = false;
        this.isCommitPickerOpen = false;
        this.searchModel.close();
        this.searchModel.setSearchQuery('');
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  willMount() {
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
    if (this.imageUrl) URL.revokeObjectURL(this.imageUrl);
  }

  @actionBound
  applyQueryState(data: FilesQueryData) {
    const branch = data.branch || this.defaultBranch;

    if (branch && branch !== this.selectedBranch) {
      this.selectedBranch = branch;
    } else if (!this.selectedBranch && branch) {
      this.selectedBranch = branch;
    }

    if (data.commit !== this.commitsModel.selectedCommitSha) {
      this.commitsModel.selectedCommitSha = data.commit;
    }

    if (data.file) {
      if (data.file !== this.treeModel.selectedFilePath) {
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
    return this.parentViewModel.projectId;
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
    return this.parentViewModel.project;
  }

  @computed
  get defaultBranch() {
    return this.project?.default_branch?.trim() ?? null;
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
    return this.globals.stores.settings.activeConnection;
  }

  @computed
  get projectPath() {
    return this.project?.path_with_namespace ?? '';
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
    const branches = this.branchesQuery.data ?? [];

    return [...branches].sort((left, right) => {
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
    const content = this.fileContentQuery.data;
    return typeof content === 'string' ? content : (content?.content ?? null);
  }

  @computed
  get fileImage() {
    const content = this.fileContentQuery.data;
    return typeof content === 'string' ? null : (content?.blob ?? null);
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
