import { actionBound, computed, observable, reaction, runInAction } from 'mobx';
import type {
  GitLabMergeRequestDC,
  GitLabProjectLabelDC,
  GitLabUserDC,
} from '@/shared/api/gitlab';
import { gitlabApi } from '@/shared/api/gitlab';
import { createConnectionProfileQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import {
  createLabelCandidatesQuery,
  createMergeRequestApprovalStateQuery,
  createMergeRequestMetadataQuery,
  createReviewerCandidatesQuery,
} from '@/shared/api/gitlab/queries/merge-requests/metadata';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { Globals } from '@/shared/model/globals';

export interface LabelOption {
  id?: string;
  name: string;
  color?: string;
  description?: string | null;
  archived?: boolean;
}

export const asLabelOption = (label: GitLabProjectLabelDC): LabelOption => ({
  ...label,
  id: `gid://gitlab/Label/${label.id}`,
});

type Field = 'reviewers' | 'labels';
const labelSuggestionLimit = 4;

interface EditorOptions {
  globals: Globals;
  abortSignal: AbortSignal;
  target: () => {
    projectId: number;
    projectPath: string;
    mr: GitLabMergeRequestDC;
  } | null;
  refresh: () => Promise<unknown>;
}

export class MrMetadataEditor {
  readonly metadata;
  readonly reviewerCandidates;
  readonly approvalState;
  private readonly labelCatalog;
  private readonly labelSearch;
  readonly profile;
  @observable accessor field: Field | null = null;
  @observable accessor search = '';
  @observable accessor ruleId = '';
  @observable accessor rulePickerOpen = false;
  @observable accessor approvalHelpOpen = false;
  @observable accessor approvalHelpAbove = false;
  @observable private accessor remoteSearch = '';
  @observable accessor busy = false;
  @observable private accessor actionError: {
    field: Field;
    error: Error;
  } | null = null;
  @observable private accessor rereviewRecipient: string | null = null;
  @observable accessor creatingLabel = false;
  @observable accessor pickerAbove = false;
  @observable accessor labelName = '';
  @observable accessor labelDescription = '';
  @observable accessor labelColor = '#428bca';
  private searchTimer?: ReturnType<typeof setTimeout>;
  private approvalHelpTimer?: ReturnType<typeof setTimeout>;
  private approvalHelpPinned = false;

  constructor(private readonly options: EditorOptions) {
    const { globals, abortSignal, target } = options;
    this.metadata = createMergeRequestMetadataQuery({
      globals,
      abortSignal,
      params: () => {
        const current = target();
        return (
          current && { projectPath: current.projectPath, iid: current.mr.iid }
        );
      },
    });

    const pickerParams = (field: Field) => {
      const current = target();
      return (
        this.field === field &&
        current && {
          projectId: current.projectId,
          search: this.remoteSearch || undefined,
        }
      );
    };
    this.approvalState = createMergeRequestApprovalStateQuery({
      globals,
      abortSignal,
      params: () => {
        const current = target();
        return (
          (this.field === 'reviewers' || this.approvalHelpOpen) &&
          current && {
            projectId: current.projectId,
            iid: current.mr.iid,
          }
        );
      },
      queryOptions: { retry: false },
    });
    this.reviewerCandidates = createReviewerCandidatesQuery({
      globals,
      abortSignal,
      queryOptions: { retry: false },
      params: () => !this.selectedRule && pickerParams('reviewers'),
    });
    this.labelCatalog = createLabelCandidatesQuery({
      globals,
      abortSignal,
      queryOptions: { retry: false, staleTime: 20_000 },
      params: () => {
        const current = target();
        return this.canUpdate && current && { projectId: current.projectId };
      },
    });
    this.labelSearch = createLabelCandidatesQuery({
      globals,
      abortSignal,
      queryOptions: { retry: false },
      params: () => !!this.remoteSearch && pickerParams('labels'),
    });
    reaction(
      () =>
        this.canUpdate &&
        this.labelCatalog.hasNextPage &&
        !this.labelCatalog.isFetching &&
        !this.labelCatalog.error,
      (loadMore) => {
        if (loadMore) void this.labelCatalog.fetchNextPage();
      },
      { signal: abortSignal, fireImmediately: true },
    );
    this.profile = createConnectionProfileQuery(
      () =>
        this.field === 'reviewers'
          ? globals.stores.settings.activeConnection
          : null,
      abortSignal,
    );
    reaction(() => this.scope, this.close, { signal: abortSignal });
    abortSignal.addEventListener(
      'abort',
      () => {
        clearTimeout(this.searchTimer);
        this.keepApprovalHelpOpen();
      },
      { once: true },
    );
  }

  private get scope() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const target = this.options.target();
    return connection && target
      ? `${connection.id}/${connection.credentialsRevision}/${target.projectId}/${target.mr.iid}`
      : null;
  }

  get errorMessage() {
    return this.field === null ? undefined : this.errorFor(this.field);
  }

  errorFor(field: Field) {
    return this.actionError?.field === field
      ? this.actionError.error.message
      : undefined;
  }

  get canUpdate() {
    return (
      !!this.scope &&
      !this.metadata.isPending &&
      this.metadata.data?.canUpdate !== false
    );
  }

  get canCreateLabel() {
    return this.canUpdate && this.metadata.data?.canCreateLabel !== false;
  }

  get rereviewNotice() {
    return (
      this.rereviewRecipient &&
      t('mrMetadata.rereviewSent', { name: this.rereviewRecipient })
    );
  }

  @computed
  get reviewers() {
    return this.options.target()?.mr.reviewers ?? [];
  }

  @computed
  get labels(): LabelOption[] {
    const names = this.options.target()?.mr.labels ?? [];
    const metadata = new Map(
      this.metadata.data?.labels.map((label) => [
        label.title,
        { ...label, name: label.title },
      ]),
    );
    return names.map((name) => metadata.get(name) ?? { name });
  }

  get labelCandidates() {
    return this.remoteSearch ? this.labelSearch : this.labelCatalog;
  }

  @computed
  get labelSuggestions() {
    // The tail is only known once the catalog has reached its last page.
    if (this.labelCatalog.hasNextPage) return [];
    const suggestions = new Map<string, LabelOption>();
    const applied = new Set(this.labels.map(({ name }) => name));
    for (const page of this.labelCatalog.data?.pages ?? []) {
      for (const label of page.items) {
        if (
          label.archived ||
          applied.has(label.name) ||
          suggestions.has(label.name)
        )
          continue;
        suggestions.set(label.name, asLabelOption(label));
      }
    }
    return [...suggestions.values()].slice(-labelSuggestionLimit);
  }

  @computed
  get approvalRules() {
    return (this.approvalState.data?.rules ?? []).filter(
      (rule) => rule.approvals_required > 0 && rule.eligible_approvers?.length,
    );
  }

  @computed
  get outstandingApprovalRules() {
    const reviewers = new Set(this.reviewers.map(({ id }) => id));
    return (this.approvalState.data?.rules ?? []).flatMap((rule) => {
      const approved = new Set(rule.approved_by?.map(({ id }) => id));
      const remaining = rule.approvals_required - approved.size;
      if (remaining <= 0) return [];
      const candidates = new Map<number, GitLabUserDC>();
      for (const user of rule.eligible_approvers ?? []) {
        if (!approved.has(user.id)) candidates.set(user.id, user);
      }
      return [
        {
          id: rule.id,
          name: rule.name,
          remaining,
          candidates: [...candidates.values()].sort(
            (a, b) => Number(reviewers.has(b.id)) - Number(reviewers.has(a.id)),
          ),
        },
      ];
    });
  }

  private openApprovalHelp(trigger: HTMLButtonElement) {
    const { top, bottom } = trigger.getBoundingClientRect();
    const height = window.innerHeight;
    this.approvalHelpAbove = height - bottom < Math.min(top, height * 0.4 + 6);
    this.approvalHelpOpen = true;
  }

  @actionBound
  toggleApprovalHelp(trigger: HTMLButtonElement) {
    if (this.approvalHelpPinned) {
      this.closeApprovalHelp();
      return;
    }
    if (this.field !== null) this.close();
    this.keepApprovalHelpOpen();
    this.approvalHelpPinned = true;
    this.openApprovalHelp(trigger);
  }

  @actionBound
  hoverApprovalHelp(trigger: HTMLButtonElement) {
    this.keepApprovalHelpOpen();
    if (!this.approvalHelpOpen && this.field === null) {
      this.openApprovalHelp(trigger);
    }
  }

  keepApprovalHelpOpen() {
    clearTimeout(this.approvalHelpTimer);
  }

  scheduleApprovalHelpClose() {
    this.keepApprovalHelpOpen();
    if (!this.approvalHelpPinned && this.approvalHelpOpen) {
      this.approvalHelpTimer = setTimeout(this.closeApprovalHelp, 150);
    }
  }

  @actionBound
  closeApprovalHelp() {
    this.keepApprovalHelpOpen();
    this.approvalHelpPinned = false;
    this.approvalHelpOpen = false;
  }

  @computed
  get selectedRule() {
    return this.approvalRules.find((rule) => String(rule.id) === this.ruleId);
  }

  @actionBound
  toggleRulePicker() {
    this.rulePickerOpen = !this.rulePickerOpen;
  }

  @actionBound
  closeRulePicker() {
    this.rulePickerOpen = false;
  }

  @actionBound
  selectRule(id: string) {
    this.ruleId = id;
    this.closeRulePicker();
  }

  private get reviewerSearch() {
    return this.search.trim().replace(/^@/, '');
  }

  get reviewerSearchPending() {
    return !this.selectedRule && this.reviewerSearch !== this.remoteSearch;
  }

  private matchesReviewer(user: GitLabUserDC) {
    const query = this.reviewerSearch.toLocaleLowerCase();
    return `${user.name} ${user.username}`.toLocaleLowerCase().includes(query);
  }

  @computed
  get assignedReviewersToShow() {
    return this.reviewers.filter((user) => this.matchesReviewer(user));
  }

  @computed
  private get approvalSuggestions() {
    const suggestions = new Map<
      number,
      { user: GitLabUserDC; rules: string[] }
    >();
    for (const rule of this.outstandingApprovalRules) {
      for (const user of rule.candidates) {
        let suggestion = suggestions.get(user.id);
        if (!suggestion) {
          suggestion = { user, rules: [] };
          suggestions.set(user.id, suggestion);
        }
        if (!suggestion.rules.includes(rule.name))
          suggestion.rules.push(rule.name);
      }
    }
    return suggestions;
  }

  @computed
  get availableReviewersToShow() {
    const rule = this.selectedRule;
    const self = this.profile.data;
    const users = new Map<number, GitLabUserDC>();
    const add = (user: GitLabUserDC) => {
      if (!this.hasReviewer(user.id) && !users.has(user.id)) {
        users.set(user.id, user);
      }
    };

    if (
      self &&
      (!rule || rule.eligible_approvers?.some(({ id }) => id === self.id))
    ) {
      if (this.matchesReviewer(self)) add(self);
    }
    if (rule) {
      for (const user of rule.eligible_approvers ?? []) {
        if (this.matchesReviewer(user)) add(user);
      }
    } else {
      if (!this.reviewerSearchPending) {
        for (const page of this.reviewerCandidates.data?.pages ?? []) {
          for (const user of page.items) add(user);
        }
      }
      for (const { user } of this.approvalSuggestions.values()) {
        if (this.matchesReviewer(user)) add(user);
      }
    }
    return [...users.values()]
      .map((user) => ({
        user,
        approvalRules: this.approvalSuggestions.get(user.id)?.rules ?? [],
      }))
      .sort((a, b) => b.approvalRules.length - a.approvalRules.length);
  }

  @computed
  get labelsToShow() {
    const query = this.remoteSearch.toLocaleLowerCase();
    const selected = this.labels.filter((label) =>
      `${label.name} ${label.description ?? ''}`
        .toLocaleLowerCase()
        .includes(query),
    );
    const available = (
      this.labelCandidates.data?.pages.flatMap((page) => page.items) ?? []
    )
      .filter((label) => !label.archived)
      .map(asLabelOption);
    // The MR returns names for selected labels. Preserve those IDs over any
    // same-name catalog entries that are shadowed by a project label.
    return [
      ...new Map(
        [
          ...available,
          ...selected.map((label) =>
            label.id
              ? label
              : (available.find((item) => item.name === label.name) ?? label),
          ),
        ].map((label) => [label.name, label]),
      ).values(),
    ].sort(
      (a, b) => Number(this.hasLabel(b.name)) - Number(this.hasLabel(a.name)),
    );
  }

  hasReviewer(id: number) {
    return this.reviewers.some((user) => user.id === id);
  }

  hasLabel(name: string) {
    return this.labels.some((label) => label.name === name);
  }

  focusPickerInput = (input: HTMLInputElement | null) => {
    input?.focus({ preventScroll: true });
  };

  @actionBound
  togglePicker(field: Field, trigger: HTMLButtonElement) {
    if (!this.canUpdate || this.busy) return;
    if (this.field === field) {
      this.close();
      return;
    }
    const { top, bottom } = trigger.getBoundingClientRect();
    const height = window.innerHeight;
    this.pickerAbove = height - bottom < Math.min(top, height * 0.45 + 6);
    this.close();
    this.field = field;
  }

  @actionBound
  close() {
    clearTimeout(this.searchTimer);
    this.field = null;
    this.ruleId = '';
    this.closeRulePicker();
    this.closeApprovalHelp();
    this.search = '';
    this.remoteSearch = '';
    this.creatingLabel = false;
    this.actionError = null;
    this.rereviewRecipient = null;
  }

  @actionBound
  setSearch(value: string) {
    this.search = value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(
      () =>
        runInAction(() => {
          const term = value.trim();
          this.remoteSearch =
            this.field === 'reviewers' ? term.replace(/^@/, '') : term;
        }),
      220,
    );
  }

  @actionBound
  startLabel() {
    this.labelName = this.search.trim();
    this.labelColor = '#428bca';
    this.labelDescription = '';
    this.actionError = null;
    this.rereviewRecipient = null;
    this.creatingLabel = true;
  }

  @actionBound
  cancelLabel() {
    this.creatingLabel = false;
    this.actionError = null;
    this.rereviewRecipient = null;
  }

  @actionBound
  updateLabelDraft(field: 'name' | 'description' | 'color', value: string) {
    if (field === 'name') this.labelName = value;
    else if (field === 'description') this.labelDescription = value;
    else this.labelColor = value;
  }

  private async mutate(
    field: Field,
    operation: (
      connection: NonNullable<
        Globals['stores']['settings']['activeConnection']
      >,
      target: { projectId: number; projectPath: string; iid: number },
      signal: AbortSignal,
    ) => Promise<unknown>,
  ) {
    const { globals, target, abortSignal } = this.options;
    const current = target();
    const connection = globals.stores.settings.activeConnection;
    const scope = this.scope;
    if (!current || !connection || !scope || this.busy || !this.canUpdate)
      return false;

    this.busy = true;
    this.actionError = null;
    this.rereviewRecipient = null;
    try {
      await operation(
        connection,
        { ...current, iid: current.mr.iid },
        abortSignal,
      );
      if (scope !== this.scope || abortSignal.aborted) return false;
      await Promise.all([
        this.options.refresh(),
        this.metadata.refetch(),
        this.field === 'reviewers' && this.approvalState.refetch(),
      ]);
      return scope === this.scope && !abortSignal.aborted;
    } catch (error) {
      if (scope === this.scope && !abortSignal.aborted)
        runInAction(() => {
          this.actionError = {
            field,
            error:
              error instanceof Error
                ? error
                : new LocalizedError('common.couldNotCompleteTheAction'),
          };
        });
      return false;
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }

  @actionBound
  toggleReviewer(user: GitLabUserDC) {
    return this.setReviewer(user.username, !this.hasReviewer(user.id));
  }

  @actionBound
  removeReviewer(username: string) {
    return this.setReviewer(username, false);
  }

  private setReviewer(username: string, selected: boolean) {
    return this.mutate('reviewers', (connection, target, signal) =>
      gitlabApi.changeMergeRequestReviewer(
        connection,
        target,
        username,
        selected,
        signal,
      ),
    );
  }

  @actionBound
  async rereview(user: GitLabUserDC) {
    if (!this.hasReviewer(user.id)) return;
    const saved = await this.mutate('reviewers', (connection, target, signal) =>
      gitlabApi.requestMergeRequestRereview(
        connection,
        target,
        user.id,
        signal,
      ),
    );
    if (saved && this.field === 'reviewers')
      runInAction(() => {
        this.rereviewRecipient = user.name;
      });
  }

  @actionBound
  toggleLabel(label: LabelOption) {
    return this.setLabel(label, !this.hasLabel(label.name));
  }

  @actionBound
  setLabel(label: LabelOption, selected: boolean) {
    return this.mutate('labels', (connection, target, signal) =>
      gitlabApi.changeMergeRequestLabel(
        connection,
        target,
        label,
        selected,
        signal,
      ),
    );
  }

  @actionBound
  async saveLabel() {
    const name = this.labelName.trim();
    if (
      !this.canCreateLabel ||
      !name ||
      !/^#[0-9a-f]{6}$/i.test(this.labelColor)
    )
      return;
    const label = {
      name,
      color: this.labelColor,
      description: this.labelDescription.trim(),
    };
    const scope = this.scope;
    const saved = await this.mutate(
      'labels',
      async (connection, target, signal) => {
        const created = await gitlabApi.createProjectLabel(
          connection,
          target.projectId,
          label,
          signal,
        );
        try {
          await gitlabApi.changeMergeRequestLabel(
            connection,
            target,
            asLabelOption(created),
            true,
            signal,
          );
        } catch (error) {
          if (scope === this.scope) this.cancelLabel();
          throw new LocalizedError('mrMetadata.labelCreatedNotAttached', {
            name: created.name,
            error: error instanceof Error ? error.message : '',
          });
        } finally {
          if (scope === this.scope && !signal.aborted) {
            void this.labelCatalog.invalidate();
            if (this.field === 'labels' && this.remoteSearch)
              void this.labelSearch.invalidate();
          }
        }
      },
    );
    if (saved) this.cancelLabel();
  }
}
