import { actionBound, computed, observable } from '@xmob/core';
import {
  type Period,
  validPeriod,
} from '@/entities/gitlab-merge-requests/model/auto-close/store';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { getLocale, t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';

function duration({ amount, unit }: Period) {
  return new Intl.NumberFormat(getLocale(), { style: 'unit', unit }).format(
    amount,
  );
}

export class AutoCloseVM extends WorkspaceVM<{ projectId: number }> {
  @observable private accessor draftAmount: string | undefined;
  @observable private accessor draftUnit: Period['unit'] | undefined;

  @computed get rule() {
    const { settings, autoClose } = this.globals.stores;
    const connection = settings.activeConnection;
    return connection && autoClose.ruleFor(connection, this.payload.projectId);
  }

  @computed get amount() {
    return this.draftAmount ?? String(this.rule?.amount ?? 30);
  }

  @computed get unit() {
    return this.draftUnit ?? this.rule?.unit ?? 'day';
  }

  @computed get period(): Period | undefined {
    const period = { amount: Number(this.amount), unit: this.unit };
    return /^\d+$/.test(this.amount) && validPeriod(period)
      ? period
      : undefined;
  }

  @computed get canSave() {
    return (
      !!this.period &&
      (this.period.amount !== this.rule?.amount ||
        this.period.unit !== this.rule.unit)
    );
  }

  @computed get status() {
    return this.rule
      ? t('autoClose.enabled', { period: duration(this.rule) })
      : t('autoClose.disabled');
  }

  @computed get lastCheck() {
    if (!this.rule) return undefined;
    if (!isOnline()) return { text: t('connection.noNetwork') };
    const result = this.globals.stores.autoClose.lastCheck(this.rule);
    if (!result) return { text: t('autoClose.checking') };
    return {
      text: t('autoClose.checked', {
        date: new Date(result.time).toLocaleString(getLocale(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
        closed: result.closed,
      }),
      failed: result.failed,
    };
  }

  @actionBound setAmount(value: string) {
    this.draftAmount = value;
  }

  @actionBound setUnit(value: string) {
    if (value === 'hour' || value === 'day') this.draftUnit = value;
  }

  @actionBound save() {
    const { settings, autoClose, repository } = this.globals.stores;
    const { projectId } = this.payload;
    const connection = settings.activeConnection;
    if (!this.canSave || !this.period || !connection) return;
    const project = repository.project;
    if (
      !window.confirm(
        t('autoClose.confirm', {
          project:
            project?.id === projectId
              ? project.path_with_namespace
              : `#${projectId}`,
          period: duration(this.period),
        }),
      )
    )
      return;
    autoClose.save(connection, projectId, this.period);
    this.draftAmount = undefined;
    this.draftUnit = undefined;
  }

  @actionBound disable() {
    const { settings, autoClose } = this.globals.stores;
    const connection = settings.activeConnection;
    if (!connection || !this.rule) return;
    this.draftAmount = String(this.rule.amount);
    this.draftUnit = this.rule.unit;
    autoClose.save(connection, this.payload.projectId, undefined);
  }
}
