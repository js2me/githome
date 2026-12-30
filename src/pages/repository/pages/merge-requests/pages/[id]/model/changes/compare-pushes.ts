import { actionBound, computed, observable } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { resolvePushComparison } from '@/features/merge-requests/model/versions/comparison';
import { t } from '@/shared/lib/i18n';
import type { MergeRequestDetailVM } from '../merge-request-detail';
import { getVersionLabel } from './diff-version-picker';

export class ComparePushes {
  readonly dialog = createRef<HTMLDialogElement>();
  @observable accessor from = 0;
  @observable accessor to = 0;
  constructor(private readonly detail: MergeRequestDetailVM) {}

  private get diff() {
    return this.detail.parentViewModel.mrInfo.gitDiff;
  }

  @computed get options() {
    const versions = this.diff.versions;
    return versions.map((version, index) => ({
      id: version.id,
      label: `${version.head_commit_sha?.slice(0, 8) || '—'} · ${getVersionLabel(version, index, versions.length)}`,
    }));
  }

  @computed get canCompare() {
    return Boolean(
      resolvePushComparison(
        this.diff.versions,
        this.from,
        this.to,
        this.detail.parentViewModel.projectId ?? 0,
      ),
    );
  }

  @computed get title() {
    const pair = this.diff.comparison;
    if (!pair) return t('reviewCompare.title');
    const versions = this.diff.versions;
    const number = (id: number) =>
      versions.length - versions.findIndex((item) => item.id === id);
    return t('reviewCompare.range', {
      from: number(pair.fromId),
      to: number(pair.toId),
    });
  }

  @computed get hint() {
    const { comparing, ignoreWhitespace, hiddenWhitespaceFiles, reviewDiff } =
      this.diff;
    if (!reviewDiff) return '';
    if (
      comparing &&
      reviewDiff.complete &&
      !reviewDiff.changes.length &&
      !hiddenWhitespaceFiles
    )
      return t('reviewCompare.identical');
    const hints = [];
    if (ignoreWhitespace && !comparing) hints.push(t('reviewCompare.filtered'));
    if (hiddenWhitespaceFiles)
      hints.push(t('reviewCompare.hidden', { count: hiddenWhitespaceFiles }));
    return hints.join(' ');
  }

  @actionBound open() {
    const versions = this.diff.versions;
    this.to = this.diff.selectedVersionId ?? versions[0]?.id;
    const targetIndex = versions.findIndex((v) => v.id === this.to);
    this.from =
      this.diff.comparison?.fromId ??
      versions[targetIndex + 1]?.id ??
      versions[1]?.id;
    if (this.from === this.to) this.from = versions[0]?.id;
    this.dialog.current?.showModal();
  }

  @actionBound setFrom(id: number) {
    this.from = id;
  }
  @actionBound setTo(id: number) {
    this.to = id;
  }

  @actionBound apply() {
    if (!this.canCompare) return;
    this.dialog.current?.close();
    this.detail.comparePushes(this.from, this.to);
  }
}
