import { actionBound, computed, observable, observableRef } from '@xmob/core';
import { ForkDirectory } from '@/features/resource-management/forks/model/directory';
import {
  type ProjectRef,
  validId,
  validPath,
} from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { createProjectBranchSuggestionsQuery } from '@/shared/api/gitlab/queries/repository';
import type { FilesPageVM } from '../../vm';

class ComparisonRevision {
  @observableRef accessor project: ProjectRef;
  @observable accessor ref: string;
  readonly branches;
  constructor(
    private readonly files: FilesPageVM,
    project: ProjectRef,
    ref: string,
    signal: AbortSignal,
  ) {
    this.project = project;
    this.ref = ref;
    this.branches = createProjectBranchSuggestionsQuery({
      globals: files.globals,
      abortSignal: signal,
      params: () =>
        this.project.id !== files.projectId && {
          projectId: this.project.id,
          search: '',
        },
      queryOptions: { retry: false },
    });
  }
  get options() {
    return this.project.id === this.files.projectId
      ? this.files.branchOptions
      : (this.branches.data ?? []);
  }
  @actionBound setRef(value: string) {
    this.ref = value;
  }
}

export class ComparisonInput {
  readonly from: ComparisonRevision;
  readonly to: ComparisonRevision;
  readonly directory?: ForkDirectory;
  readonly self: ProjectRef;
  readonly upstream?: ProjectRef;
  @observable accessor expanded = false;
  constructor(
    private readonly files: FilesPageVM,
    signal: AbortSignal,
  ) {
    const target = files.operations.target?.name ?? files.ref;
    const source = files.ref === target ? files.defaultBranch : files.ref;
    const self = { id: files.projectId!, fullPath: files.projectPath };
    const root = files.project?.forked_from_project;
    this.self = self;
    if (root && validId(root.id) && validPath(root.path_with_namespace))
      this.upstream = { id: root.id, fullPath: root.path_with_namespace };
    if (files.connection && validId(self.id))
      this.directory = new ForkDirectory(
        { connection: files.connection, ...(this.upstream ?? self) },
        signal,
      );
    this.from = new ComparisonRevision(files, self, source ?? '', signal);
    this.to = new ComparisonRevision(
      files,
      self,
      target === source ? '' : (target ?? ''),
      signal,
    );
  }

  @computed get projects() {
    const options = [
      this.self,
      ...(this.upstream ? [this.upstream] : []),
      this.from.project,
      this.to.project,
      ...(this.directory?.items ?? []),
    ];
    return [
      ...new Map(options.map((project) => [project.id, project])).values(),
    ];
  }
  get ready() {
    const from = this.from.ref.trim();
    const to = this.to.ref.trim();
    return (
      !!from &&
      !!to &&
      (from !== to || this.from.project.id !== this.to.project.id)
    );
  }
  @actionBound toggle() {
    this.files.operations.clearComparison();
    this.expanded = !this.expanded;
    if (!this.expanded) {
      this.from.project = this.self;
      this.to.project = this.self;
      this.directory?.reset();
      return;
    }
    if (this.upstream) this.from.project = this.upstream;
    // Keep the same named branch on both sides for a fork comparison.
    if (!this.to.ref) this.to.ref = this.files.ref ?? this.from.ref;
    void this.directory?.load();
  }
  @actionBound choose(side: 'from' | 'to', id: number) {
    const project = this.projects.find((project) => project.id === id);
    if (!project || !this.expanded) return;
    this.files.operations.clearComparison();
    this[side].project = project;
  }
  @actionBound swap() {
    this.files.operations.clearComparison();
    const { project, ref } = this.from;
    this.from.project = this.to.project;
    this.from.ref = this.to.ref;
    this.to.project = project;
    this.to.ref = ref;
  }
  @actionBound compare(straight: boolean) {
    if (!this.ready) return;
    return this.files.operations.compare(
      this.from.ref,
      this.to.ref,
      straight,
      this.expanded
        ? { from: this.from.project, to: this.to.project }
        : undefined,
    );
  }
}
