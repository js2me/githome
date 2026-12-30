import { actionBound, observable, observableRef } from '@xmob/core';
import type { Branch } from '@/shared/api/gitlab/endpoints/projects/approvals/rules';
import type {
  Service,
  Target,
} from '@/shared/api/gitlab/endpoints/projects/status-checks/contracts';
import {
  type Edit,
  sameTargets,
  validName,
} from '@/shared/api/gitlab/endpoints/projects/status-checks/normalize';
import { t } from '@/shared/lib/i18n';

export function coverage(branches: Target[]) {
  return branches.length
    ? branches.map(({ name }) => name).join(', ')
    : t('management.allBranches');
}
export function signature(hmac?: boolean) {
  return t(
    hmac === true
      ? 'statusServices.signed'
      : hmac === false
        ? 'statusServices.unsigned'
        : 'statusServices.unknown',
  );
}

export class ServiceDraft {
  @observable accessor name: string;
  @observable accessor replace: boolean;
  @observable accessor hmac: boolean;
  @observable accessor selected: boolean;
  @observableRef accessor targets: Target[];
  @observable accessor filter = '';
  @observable accessor entered = false;
  @observable accessor reenter = false;

  constructor(
    readonly choices: Branch[] | undefined,
    readonly initial?: Service,
  ) {
    this.name = initial?.name ?? '';
    this.replace = !initial;
    this.hmac = initial?.hmac ?? false;
    this.targets = initial?.branches ?? [];
    this.selected = this.targets.length > 0;
  }
  get visible() {
    const needle = this.filter.toLowerCase().trim();
    return this.choices?.filter(({ name }) =>
      name.toLowerCase().includes(needle),
    );
  }
  get dirty() {
    return (
      this.entered ||
      this.name !== (this.initial?.name ?? '') ||
      this.replace !== !this.initial ||
      this.hmac !== (this.initial?.hmac ?? false) ||
      this.selected !== !!this.initial?.branches.length ||
      !sameTargets(this.edit.branches, this.initial?.branches ?? [])
    );
  }
  get ready() {
    return (
      validName(this.name) &&
      this.dirty &&
      (!this.selected || !!this.targets.length)
    );
  }
  get edit(): Edit {
    return {
      id: this.initial?.id,
      name: this.name,
      hmac: this.hmac,
      replace: this.replace,
      branches: this.selected ? this.targets : [],
    };
  }
  @actionBound set<
    K extends 'name' | 'replace' | 'hmac' | 'selected' | 'filter' | 'entered',
  >(key: K, value: ServiceDraft[K]) {
    Object.assign(this, { [key]: value });
  }
  @actionBound toggle({ id, name }: Target) {
    this.targets = this.targets.some((branch) => id === branch.id)
      ? this.targets.filter((branch) => id !== branch.id)
      : [...this.targets, { id, name }].sort((a, b) => a.id - b.id);
  }
  @actionBound resetPrivateFields() {
    this.entered = false;
    this.reenter = this.replace || (!this.initial && this.hmac);
  }
}
