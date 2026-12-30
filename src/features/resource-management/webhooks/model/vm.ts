import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  changed,
  confirmation,
  type Delivery,
  type DeliveryPage,
  type HookProblem,
  identity,
  type Webhook,
  WebhookError,
  type WebhookReport,
  type WebhookScope,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/contracts';
import {
  type Proposal,
  planHook,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/edit/plan';
import type {
  Collection,
  WebhookSecrets,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/edit/secrets';
import {
  canTest,
  type HistoryFilter,
  type HookEvent,
  validCode,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/events';
import {
  listHooks,
  readDeliveries,
  readHook,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/read';
import {
  type HookChange,
  saveHook,
} from '@/shared/api/gitlab/endpoints/projects/webhooks/write';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import { WebhookDraft } from './editor';

type Pane =
  | 'list'
  | 'create'
  | 'edit'
  | 'history'
  | 'test'
  | 'resend'
  | 'delete'
  | 'removeKey';
type OpenPane = 'history' | 'edit' | 'delete' | 'test';
type Props = WebhookScope & { onClose: () => void };
const reason = (error: unknown): HookProblem =>
  error instanceof WebhookError ? error.reason : 'failed';

export class WebhooksVM extends WorkspaceVM<Props> {
  readonly scope: WebhookScope = {
    connection: { ...this.payload.connection },
    kind: this.payload.kind,
    id: this.payload.id,
    fullPath: this.payload.fullPath,
  };
  @observableRef accessor report: WebhookReport | undefined;
  @observableRef accessor hook: Webhook | undefined;
  @observableRef accessor draft: WebhookDraft | undefined;
  @observableRef accessor review: Proposal | undefined;
  @observableRef accessor deliveries: DeliveryPage | undefined;
  @observableRef accessor delivery: Delivery | undefined;
  @observableRef accessor remove:
    | { collection: Collection; key: string }
    | undefined;
  @observable accessor pane: Pane = 'list';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor preparing = false;
  @observable accessor error: HookProblem | undefined;
  @observable accessor notice = '';
  @observable accessor search = '';
  @observable accessor filter: HookEvent | '' = '';
  @observable accessor status: HistoryFilter = '';
  @observable accessor event: HookEvent | undefined;
  @observable accessor confirmation = '';
  @observable accessor confirmed = false;
  private input?: WebhookSecrets;

  protected override willMount() {
    this.unmountSignal.addEventListener('abort', () => this.input?.clear(), {
      once: true,
    });
    void this.reload();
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
      active.gitToken === connection.gitToken &&
      active.gitlabUrl === connection.gitlabUrl &&
      identity(this.scope) === identity(this.payload) &&
      active.credentialsRevision === connection.credentialsRevision
    );
  }
  get busy() {
    return this.loading || this.writing || this.preparing;
  }
  get blocked() {
    return (
      this.error === 'changed' ||
      this.error === 'denied' ||
      this.error === 'uncertain'
    );
  }
  get ready() {
    return (
      !this.busy &&
      !this.blocked &&
      !!this.report &&
      this.online &&
      this.current
    );
  }
  get dirty() {
    return !!(this.draft?.dirty || this.review);
  }
  get title(): MessageKey {
    if (this.review) return 'approvalDefaults.review';
    return this.pane === 'list' ? 'hooks.title' : `hooks.${this.pane}`;
  }
  @computed get visible() {
    const search = this.search.toLowerCase().trim();
    return (
      this.report?.hooks.filter(
        (hook) =>
          (!this.filter || hook.events[this.filter]) &&
          (!search ||
            [hook.name, hook.origin, hook.description, `#${hook.id}`].some(
              (text) => text.toLowerCase().includes(search),
            )),
      ) ?? []
    );
  }
  @computed get typed() {
    if (!this.hook) return '';
    if (
      this.pane === 'delete' ||
      this.pane === 'removeKey' ||
      (this.review && this.draft?.fields.replace)
    )
      return confirmation(this.scope, this.hook);
    return '';
  }
  get canSubmit() {
    if (!this.ready) return false;
    if (this.pane === 'list' || this.pane === 'history') return false;
    if (this.typed) return this.confirmation === this.typed;
    if (this.review || this.pane === 'resend' || this.pane === 'test')
      return this.confirmed && (this.pane !== 'test' || !!this.event);
    return !!this.draft;
  }
  get submitLabel(): MessageKey {
    if (this.writing) return 'common.saving';
    if (this.review) return this.hook ? 'common.save' : 'management.create';
    if (this.pane === 'test') return 'hooks.send';
    if (this.pane === 'resend') return 'hooks.resend';
    if (this.pane === 'delete' || this.pane === 'removeKey')
      return 'management.delete';
    return 'approvalDefaults.next';
  }
  tests(hook: Webhook) {
    return (Object.keys(hook.events) as HookEvent[]).filter(
      (key) => canTest(key) && hook.events[key],
    );
  }
  @actionBound setFilter(value: HookEvent | '') {
    this.filter = value;
  }
  @actionBound setSearch(value: string) {
    this.search = value;
  }
  @actionBound selectEvent(event: HookEvent) {
    this.event = event;
    this.confirmed = false;
  }
  @actionBound approve(value: boolean) {
    this.confirmed = value;
  }
  @actionBound type(value: string) {
    this.confirmation = value;
  }

  private clearApproval() {
    this.input?.clear();
    this.input = undefined;
    this.review = undefined;
    this.confirmation = '';
    this.confirmed = false;
    this.draft?.clear();
  }
  private reset() {
    this.clearApproval();
    this.draft = undefined;
    this.hook = undefined;
    this.pane = 'list';
    this.remove = undefined;
    this.delivery = undefined;
    this.deliveries = undefined;
    this.event = undefined;
    this.status = '';
    this.notice = '';
    this.error = undefined;
  }
  @actionBound back() {
    if (this.busy) return;
    if (this.pane === 'list') this.payload.onClose();
    else if (this.review) {
      this.clearApproval();
      this.error = undefined;
    } else if (this.pane === 'resend' && !this.blocked) {
      this.pane = 'history';
      this.delivery = undefined;
      this.confirmed = false;
      this.error = undefined;
    } else if (this.pane === 'removeKey' && !this.blocked) {
      this.pane = 'edit';
      this.remove = undefined;
      this.confirmation = '';
      this.error = undefined;
    } else if (this.blocked) void this.reload();
    else this.reset();
  }
  private async load<T>(read: () => Promise<T>, done: (value: T) => void) {
    this.loading = true;
    this.notice = '';
    this.error = undefined;
    try {
      const value = await read();
      if (this.current) runInAction(() => done(value));
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = reason(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  @actionBound async reload() {
    if (!this.current || this.busy || !this.online) return;
    this.reset();
    this.report = undefined;
    await this.load(
      () => listHooks(this.scope, this.unmountSignal),
      (report) => {
        this.report = report;
      },
    );
  }
  @actionBound create() {
    if (!this.ready || this.pane !== 'list') return;
    this.reset();
    this.pane = 'create';
    this.draft = new WebhookDraft(this.scope);
  }
  @actionBound async open(item: Webhook, pane: OpenPane) {
    if (
      !this.ready ||
      this.pane !== 'list' ||
      !this.report?.hooks.includes(item)
    )
      return;
    await this.load(
      async () => {
        const { hook } = await readHook(
          this.scope,
          item.id,
          this.unmountSignal,
        );
        if (
          hook.destination !== item.destination ||
          hook.createdAt !== item.createdAt
        )
          throw changed();
        return hook;
      },
      (hook) => {
        this.hook = hook;
        this.pane = pane;
        if (pane === 'edit') this.draft = new WebhookDraft(this.scope, hook);
        if (pane === 'test') this.event = this.tests(hook)[0];
      },
    );
    if (pane === 'history' && this.hook) await this.history(1, '');
  }
  @actionBound async history(page: number, status: HistoryFilter) {
    const hook = this.hook;
    if (!hook || this.pane !== 'history' || !this.ready) return;
    if (typeof status === 'number' && !validCode(String(status))) return;
    this.status = status;
    this.deliveries = undefined;
    await this.load(
      () =>
        readDeliveries(this.scope, hook.id, page, status, this.unmountSignal),
      (result) => {
        this.deliveries = result;
      },
    );
  }
  @actionBound resend(delivery: Delivery) {
    if (
      !this.ready ||
      this.pane !== 'history' ||
      !delivery.event ||
      !this.deliveries?.items.includes(delivery)
    )
      return;
    this.delivery = delivery;
    this.pane = 'resend';
    this.confirmed = false;
    this.notice = '';
  }
  @actionBound removeKey(collection: Collection, key: string) {
    if (!this.ready || this.dirty || this.pane !== 'edit') return;
    this.pane = 'removeKey';
    this.remove = { collection, key };
  }
  private async preview(
    form: HTMLFormElement,
    draft: WebhookDraft,
    report: WebhookReport,
  ) {
    const input = draft.capture(form);
    this.preparing = true;
    try {
      const { review } = await planHook(
        this.scope,
        report,
        this.hook,
        draft.fields,
        input,
      );
      if (this.current)
        runInAction(() => {
          this.review = review;
          this.input = input;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = reason(error);
          if (this.error === 'badPattern' || this.error === 'missingEvents')
            draft.select('events');
          if (this.error === 'badUrl' || this.error === 'duplicate')
            draft.select('destination');
          if (
            this.error === 'badSecret' ||
            this.error === 'badTemplate' ||
            this.error === 'unsafeTarget'
          )
            draft.select('options');
        });
    } finally {
      if (this.input !== input) input.clear();
      runInAction(() => {
        this.preparing = false;
      });
    }
  }
  private change(): HookChange | undefined {
    const { hook, pane, confirmation } = this;
    const confirmed = this.typed ? this.typed === confirmation : this.confirmed;
    const consent = { confirmation, confirmed };
    if (this.review && this.draft && this.input)
      return {
        kind: 'save',
        hook,
        fields: this.draft.fields,
        review: this.review,
        input: this.input,
        ...consent,
      };
    if (!hook) return;
    if (pane === 'test' && this.event)
      return { kind: 'test', event: this.event, hook, ...consent };
    if (pane === 'delete') return { kind: 'delete', hook, ...consent };
    if (pane === 'removeKey' && this.remove)
      return { kind: 'removeKey', hook, ...this.remove, ...consent };
    if (pane === 'resend' && this.delivery && this.deliveries)
      return {
        kind: 'resend',
        hook,
        delivery: this.delivery,
        page: this.deliveries.page,
        filter: this.status,
        ...consent,
      };
  }
  @actionBound async submit(form: HTMLFormElement) {
    const report = this.report;
    if (!this.canSubmit || !report) return;
    this.error = undefined;
    if (this.draft && !this.review && this.pane !== 'removeKey')
      return this.preview(form, this.draft, report);
    const change = this.change();
    if (!change) return;
    this.writing = true;
    try {
      const outcome = await saveHook(
        this.scope,
        report,
        change,
        this.unmountSignal,
        () => this.online && this.current,
      );
      if (this.current)
        runInAction(() => {
          this.reset();
          this.report = outcome.report;
          this.notice =
            change.kind === 'test'
              ? t('hooks.testSent')
              : change.kind === 'resend'
                ? t('hooks.resent', { code: outcome.responseStatus })
                : t('management.saved');
          if (change.kind === 'save') {
            this.filter = '';
            this.search = '';
          }
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.clearApproval();
          this.error = reason(error);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
