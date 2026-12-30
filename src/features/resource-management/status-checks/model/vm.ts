import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  type CheckChange,
  type CheckReport,
  type CheckScope,
  keyFor,
  type Proposal,
  type Service,
  ServiceInput,
} from '@/shared/api/gitlab/endpoints/projects/status-checks/contracts';
import {
  hasTargets,
  propose,
} from '@/shared/api/gitlab/endpoints/projects/status-checks/normalize';
import { readServicesReport } from '@/shared/api/gitlab/endpoints/projects/status-checks/read';
import { saveStatusService } from '@/shared/api/gitlab/endpoints/projects/status-checks/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { ServiceDraft } from './draft';

type Props = CheckScope & { onClose: () => void };
function problem(error: unknown): MessageKey {
  return error instanceof LocalizedError &&
    error.key.startsWith('statusServices.')
    ? error.key
    : 'statusServices.failed';
}

export class StatusServicesVM extends WorkspaceVM<Props> {
  readonly scope: CheckScope = {
    connection: { ...this.payload.connection },
    id: this.payload.id,
    fullPath: this.payload.fullPath,
  };
  @observableRef accessor report: CheckReport | undefined;
  @observableRef accessor draft: ServiceDraft | undefined;
  @observableRef accessor review: Proposal | undefined;
  @observableRef accessor remove: Service | undefined;
  @observable accessor confirmation = '';
  @observable accessor confirmed = false;
  @observable accessor allowHttp = false;
  @observable accessor loading = false;
  @observable accessor preparing = false;
  @observable accessor writing = false;
  @observable accessor feedback = false;
  @observable accessor error: MessageKey | undefined;
  private input?: ServiceInput;

  protected override willMount() {
    this.unmountSignal.addEventListener('abort', () => this.input?.clear(), {
      once: true,
    });
    void this.refresh();
  }
  get online() {
    return isOnline();
  }
  get current() {
    const { connection } = this.scope;
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.gitToken === connection.gitToken &&
      active.credentialsRevision === connection.credentialsRevision &&
      keyFor(this.payload) === keyFor(this.scope)
    );
  }
  get title(): MessageKey {
    if (this.review) return 'approvalDefaults.review';
    if (this.remove) return 'statusServices.remove';
    if (this.draft)
      return this.draft.initial ? 'statusServices.edit' : 'statusServices.add';
    return 'statusServices.title';
  }
  get main() {
    return !this.draft && !this.remove;
  }
  get dirty() {
    return !!(this.review || this.draft?.dirty);
  }
  get busy() {
    return this.writing || this.preparing;
  }
  get blocked() {
    return (
      this.error === 'statusServices.changed' ||
      this.error === 'statusServices.denied' ||
      this.error === 'statusServices.uncertain'
    );
  }
  get writable() {
    return (
      !!this.report &&
      this.current &&
      this.online &&
      !this.loading &&
      !this.busy &&
      !this.blocked
    );
  }
  available(item: Service) {
    return !!(
      this.report?.services.includes(item) &&
      item.editable &&
      hasTargets(this.report, item.branches)
    );
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.remove) return this.confirmation === this.remove.name;
    if (this.review)
      return this.confirmed && (this.review.endpoint.secure || this.allowHttp);
    return !!this.draft?.ready;
  }
  @actionBound setConfirmation(value: string) {
    this.confirmation = value;
  }
  @actionBound approve(key: 'confirmed' | 'allowHttp', value: boolean) {
    this[key] = value;
  }
  @actionBound start(item?: Service, remove = false) {
    if (!this.writable || !this.main || (item && !this.available(item))) return;
    if (remove && item) this.remove = item;
    else this.draft = new ServiceDraft(this.report?.branches, item);
    this.feedback = false;
    this.error = undefined;
  }
  private endReview() {
    this.input?.clear();
    this.input = undefined;
    this.review = undefined;
    this.allowHttp = this.confirmed = false;
    this.draft?.resetPrivateFields();
  }
  private reset() {
    this.endReview();
    this.draft = undefined;
    this.remove = undefined;
    this.confirmation = '';
  }
  @actionBound back() {
    if (this.busy) return;
    if (this.main) this.payload.onClose();
    else if (this.review) this.endReview();
    else {
      this.reset();
      if (!this.blocked) this.error = undefined;
    }
  }
  @actionBound async refresh() {
    if (!this.current || !this.online || this.loading || this.busy) return;
    this.reset();
    this.report = undefined;
    this.loading = true;
    this.error = undefined;
    this.feedback = false;
    try {
      const report = await readServicesReport(this.scope, this.unmountSignal);
      if (this.current)
        runInAction(() => {
          this.report = report;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  private async preview(
    form: HTMLFormElement,
    report: CheckReport,
    draft: ServiceDraft,
  ) {
    // Keep the private values out of observable state and clear native inputs
    // when replacing the editor with the review.
    const data = new FormData(form);
    const input = new ServiceInput(
      String(data.get('external_url') ?? ''),
      String(data.get('shared_secret') ?? ''),
    );
    this.preparing = true;
    try {
      const review = await propose(report, draft.edit, input);
      if (this.current)
        runInAction(() => {
          this.input = input;
          this.review = review;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      if (this.input !== input) input.clear();
      runInAction(() => {
        this.preparing = false;
      });
    }
  }
  private change(): CheckChange | undefined {
    if (this.remove)
      return {
        type: 'delete',
        id: this.remove.id,
        confirmation: this.confirmation,
      };
    if (this.review && this.input)
      return {
        type: 'save',
        proposal: this.review,
        input: this.input,
        confirmed: this.confirmed,
        allowHttp: this.allowHttp,
      };
  }
  @actionBound async submit(form: HTMLFormElement) {
    if (!this.canSubmit || !this.report) return;
    this.error = undefined;
    if (this.draft && !this.review)
      return this.preview(form, this.report, this.draft);
    const change = this.change();
    if (!change) return;
    this.writing = true;
    try {
      const saved = await saveStatusService(
        this.scope,
        this.report,
        change,
        this.unmountSignal,
        () => this.current && this.online,
      );
      if (this.current)
        runInAction(() => {
          this.report = saved;
          this.reset();
          this.feedback = true;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.endReview();
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
