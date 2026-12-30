import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  checkoutLabel,
  LocalCopyUiError,
  localError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  type LocalCompareApi,
  type LocalCompareFile,
  type LocalCompareRequest,
  type LocalCompareResult,
  type LocalCompareTarget,
  localComparePageSize,
} from '@/shared/lib/local-copies/compare';
import { type CopyRow, sameEntry } from '../overview';

function matchesRevisions(
  request: LocalCompareRequest,
  result: LocalCompareResult,
) {
  const { expected, target, reverse, commit } = request;
  const to = reverse ? expected.head : target.sha;
  return (
    result.from === (reverse ? target.sha : expected.head) &&
    result.to === to &&
    result.head === (commit || to) &&
    (!commit || result.commits.some((c) => c.sha === commit))
  );
}

export class BranchComparison {
  @observableRef accessor request: LocalCompareRequest | null = null;
  @observableRef accessor result: LocalCompareResult | null = null;
  @observableRef accessor file: LocalCompareFile | null = null;
  @observableRef accessor patch: ReviewFileChange | null = null;
  @observable accessor section: 'files' | 'commits' = 'files';
  @observable accessor search = '';
  @observable accessor error = '';
  @observable accessor fileError = '';
  @observable accessor fetched = '';
  private version = 0;
  private selection = 0;

  constructor(private readonly api: Partial<LocalCompareApi> | undefined) {}

  get supported() {
    return !!this.api?.compare && !!this.api.compareFile;
  }
  get labels() {
    const req = this.request;
    if (!req) return [];
    const { expected, target } = req;
    const head = {
      name: checkoutLabel(expected.branch, expected.head),
      sha: expected.head!,
    };
    const other = {
      name:
        target.kind === 'branch'
          ? target.name
          : [expected.tracking?.remote, expected.tracking?.branch].join('/'),
      sha: target.sha,
    };
    return req.reverse ? [other, head] : [head, other];
  }
  get pages() {
    return Math.ceil((this.result?.total || 0) / localComparePageSize);
  }
  get commit() {
    return this.result?.commits.find(
      (item) => item.sha === this.request?.commit,
    );
  }

  @computed get files() {
    const list = this.result?.files ?? [];
    const query = this.search.toLowerCase().trim();
    if (!query) return list;
    return list.filter(
      (item) =>
        item.path.toLowerCase().includes(query) ||
        item.oldPath?.toLowerCase().includes(query),
    );
  }

  @actionBound open(row: CopyRow, target: LocalCompareTarget) {
    const snapshot = row.snapshot;
    if (
      !this.supported ||
      this.request ||
      !snapshot?.checkout.head ||
      !sameEntry(row.entry, snapshot.checkout.entry)
    )
      return;
    const upstream = snapshot.upstream;
    if (
      target.kind === 'upstream'
        ? !upstream || target.sha !== upstream.sha
        : !snapshot.branches.some(
            (b) => b.name === target.name && b.sha === target.sha,
          )
    )
      return;
    this.fetched = row.fetched ?? '';
    this.section = 'files';
    return this.read({
      expected: snapshot.checkout,
      target,
      reverse:
        target.kind === 'upstream' && !upstream?.behind && !!upstream?.ahead,
      straight: false,
      page: 1,
    });
  }

  @actionBound close() {
    this.version++;
    this.selection++;
    this.request = null;
    this.clear();
    this.fetched = '';
  }

  private clear() {
    this.search = '';
    this.error = '';
    this.result = null;
    this.fileError = '';
    this.file = null;
    this.patch = null;
  }

  @actionBound reverse() {
    const req = this.request;
    if (req)
      return this.read({
        ...req,
        reverse: !req.reverse,
        page: 1,
        commit: undefined,
      });
  }

  @actionBound direct(straight: boolean) {
    const req = this.request;
    if (req) return this.read({ ...req, straight, commit: undefined });
  }

  @actionBound setPage(page: number) {
    if (
      this.request &&
      Number.isSafeInteger(page) &&
      page >= 1 &&
      page <= this.pages
    )
      return this.read({ ...this.request, page, commit: undefined });
  }

  @actionBound showCommit(sha?: string) {
    if (
      !this.request ||
      (sha && !this.result?.commits.some((item) => item.sha === sha))
    )
      return;
    this.section = 'files';
    return this.read({ ...this.request, commit: sha });
  }

  @actionBound show(section: 'files' | 'commits') {
    this.section = section;
    if (section === 'files' && !this.file && this.files[0])
      return this.select(this.files[0]);
  }

  @actionBound retry() {
    if (this.request) return this.read(this.request);
  }

  private async read(request: LocalCompareRequest) {
    if (!this.api?.compare) return;
    const version = ++this.version;
    this.selection++;
    this.clear();
    this.request = request;
    try {
      const value = unwrapLocal(
        await this.api.compare(request.expected.entry.id, request),
      );
      if (version !== this.version) return;
      if (!matchesRevisions(request, value))
        throw new LocalCopyUiError('localCopies.checkoutChanged');
      runInAction(() => {
        this.result = value;
      });
      if (this.section === 'files' && value.files[0])
        await this.select(value.files[0]);
    } catch (error) {
      if (version === this.version)
        runInAction(() => {
          this.error = localError(error);
        });
    }
  }

  @actionBound async select(file: LocalCompareFile) {
    const request = this.request;
    if (
      !request ||
      !this.result?.files.includes(file) ||
      !this.api?.compareFile
    )
      return;
    const selection = ++this.selection;
    this.file = file;
    this.patch = null;
    this.fileError = '';
    try {
      const value = unwrapLocal(
        await this.api.compareFile(request.expected.entry.id, request, file),
      );
      if (selection !== this.selection) return;
      runInAction(() => {
        this.patch = {
          old_path: file.oldPath ?? file.path,
          new_path: file.path,
          a_mode: file.a_mode,
          b_mode: file.b_mode,
          new_file: file.status === 'added',
          renamed_file: file.status === 'renamed',
          deleted_file: file.status === 'deleted',
          diff: value.kind === 'text' ? value.text : '',
          localPreview: value.kind === 'text' ? undefined : value.kind,
        };
      });
    } catch (error) {
      if (selection === this.selection)
        runInAction(() => {
          this.fileError = localError(error);
        });
    }
  }
}
