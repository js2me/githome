import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import {
  addedTopics,
  maxNewTopics,
  topicKey,
  topicNames,
} from '@/shared/api/gitlab/endpoints/projects/topics/names';
import {
  findTopics,
  type Topic,
} from '@/shared/api/gitlab/endpoints/projects/topics/read';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { MessageKey } from '@/shared/lib/i18n';

interface Props {
  connection: GitLabConnection;
  initial: string[];
  apply?: (names: string[]) => void;
  cancel?: () => void;
}
export class TopicsVM extends WorkspaceVM<Props> {
  private readonly connection = { ...this.payload.connection };
  readonly initial = topicNames(...this.payload.initial);
  @observableRef accessor selected = this.initial;
  @observable accessor input = '';
  @observable accessor open = false;
  @observable accessor loading = false;
  @observable accessor active = -1;
  @observable accessor error: MessageKey | undefined;
  @observableRef accessor items: Topic[] = [];
  @observable accessor next: number | undefined;
  private timer?: ReturnType<typeof setTimeout>;
  private request?: AbortController;

  protected override willMount() {
    this.unmountSignal.addEventListener('abort', () => this.stop(), {
      once: true,
    });
  }
  get filter() {
    return !!this.payload.apply;
  }
  get current() {
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === this.connection.id &&
      active.gitlabUrl === this.connection.gitlabUrl &&
      active.gitToken === this.connection.gitToken &&
      active.credentialsRevision === this.connection.credentialsRevision
    );
  }
  @computed get names() {
    return topicNames(...this.selected, this.input);
  }
  @computed get overLimit() {
    return (
      addedTopics(this.filter ? [] : this.initial, this.names).length >
      maxNewTopics
    );
  }
  @computed get suggestions() {
    const selected = new Set(this.selected.map(topicKey));
    return this.items.filter((item) => !selected.has(topicKey(item.name)));
  }
  private stop() {
    clearTimeout(this.timer);
    this.request?.abort();
    this.request = undefined;
  }
  @actionBound dismiss() {
    this.stop();
    this.open = false;
    this.active = -1;
    this.loading = false;
    this.items = [];
    this.error = undefined;
    this.next = undefined;
  }
  @actionBound show() {
    if (this.open || !this.current) return;
    this.open = true;
    this.loading = true;
    this.timer = setTimeout(() => void this.load(1), 200);
  }
  @actionBound change(text: string) {
    this.dismiss();
    this.input = text;
    if (text.includes(',')) this.add();
    else this.show();
  }
  @actionBound add(name = this.input) {
    this.selected = topicNames(...this.selected, name);
    this.input = '';
    this.dismiss();
  }
  @actionBound remove(name: string) {
    this.selected = this.selected.filter((value) => value !== name);
    this.dismiss();
  }
  @actionBound move(direction: 1 | -1) {
    this.show();
    const count = this.suggestions.length;
    if (!count) return;
    this.active =
      this.active === -1 && direction === -1
        ? count - 1
        : (this.active + direction + count) % count;
  }
  @actionBound apply() {
    if (!this.current || this.overLimit) return;
    this.payload.apply?.(this.names);
  }
  @actionBound clear() {
    this.selected = [];
    this.input = '';
    this.dismiss();
  }
  @actionBound async load(page = 1) {
    this.stop();
    if (!this.current || !this.open) return;
    this.loading = true;
    this.error = undefined;
    const request = new AbortController();
    this.request = request;
    const valid = () =>
      this.current && !request.signal.aborted && this.request === request;
    try {
      const result = await findTopics(
        this.connection,
        this.input,
        page,
        request.signal,
      );
      if (valid())
        runInAction(() => {
          const items = new Map(
            (page === 1 ? [] : this.items).map((item) => [
              topicKey(item.name),
              item,
            ]),
          );
          for (const item of result.items) items.set(topicKey(item.name), item);
          this.items = [...items.values()];
          this.next = result.hasMore ? page + 1 : undefined;
        });
    } catch (error) {
      if (valid())
        runInAction(() => {
          this.error =
            error instanceof GitLabApiError && error.status === 429
              ? 'resourceLabels.limited'
              : 'projectTopics.failed';
          this.next = page;
        });
    } finally {
      if (valid())
        runInAction(() => {
          this.loading = false;
        });
    }
  }
}
