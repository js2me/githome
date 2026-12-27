import {
  actionBound,
  computed,
  observable,
  reaction,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import {
  type CiEvent,
  type CiRule,
  type CiSource,
  jobEvents,
  pipelineEvents,
  requiresRef,
} from '@/entities/notifications/model/subscription';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { notificationSuggestions } from '@/shared/api/gitlab/endpoints/notifications/suggestions';
import { isOnline } from '@/shared/lib/query/connectivity';

export class CiRuleEditor {
  readonly form = createRef<HTMLFormElement>({
    onSet: (form) => form.scrollIntoView({ block: 'nearest' }),
  });
  private readonly id: string;
  @observable accessor source: CiSource;
  @observable accessor ref: string;
  @observable accessor job: string;
  @observable accessor events: CiEvent[];
  @observable accessor field: 'ref' | 'job' | null = null;
  @observable accessor suggestions: string[] = [];
  private readonly lifetime = new AbortController();

  constructor(
    readonly isJob: boolean,
    readonly index: number,
    initial: CiRule | undefined,
    globals: Workspace,
    projectId: number,
  ) {
    this.id = initial?.id ?? crypto.randomUUID();
    this.source = initial?.source ?? 'all';
    this.ref = initial?.ref ?? '';
    this.job = initial?.job ?? '';
    this.events = initial?.events ?? (isJob ? ['finished'] : ['changed']);
    const { notifications, settings } = globals.stores;
    let pending: AbortController | undefined;
    reaction(
      () => {
        const connection = settings.activeConnection;
        if (
          !notifications.enabled ||
          !notifications.allowed ||
          !connection ||
          !this.field ||
          !isOnline()
        )
          return null;
        if (this.field === 'job')
          return { connection, kind: 'job' as const, search: '' };
        if (this.source === 'branch' || this.source === 'tag')
          return { connection, kind: this.source, search: this.ref };
        return null;
      },
      (request) => {
        pending?.abort();
        this.suggestions = [];
        if (!request) return;
        const { connection, kind, search } = request;
        pending = new AbortController();
        const { signal } = pending;
        const timer = setTimeout(
          () => {
            void notificationSuggestions(
              connection,
              projectId,
              kind,
              search,
              signal,
            )
              .then((names) => {
                if (!signal.aborted)
                  runInAction(() => {
                    this.suggestions = names;
                  });
              })
              .catch(() => {
                /* Exact names can always be entered manually. */
              });
          },
          search ? 220 : 0,
        );
        signal.addEventListener('abort', () => clearTimeout(timer), {
          once: true,
        });
      },
      { signal: this.lifetime.signal },
    );
    this.lifetime.signal.addEventListener('abort', () => pending?.abort(), {
      once: true,
    });
  }

  dispose() {
    this.lifetime.abort();
  }
  @computed get options() {
    return this.isJob ? jobEvents : pipelineEvents;
  }
  @computed get needsRef() {
    return requiresRef(this.source);
  }
  @computed get valid() {
    return (
      this.events.length > 0 &&
      (!this.isJob || !!this.job.trim()) &&
      (!this.needsRef || !!this.ref.trim())
    );
  }
  @computed get rule(): CiRule {
    return {
      id: this.id,
      source: this.source,
      ref: this.needsRef ? this.ref.trim() : '',
      job: this.isJob ? this.job.trim() : '',
      events: this.events.slice(),
    };
  }
  @actionBound setField(field: 'ref' | 'job' | null) {
    this.field = field;
  }
  @actionBound setSource(value: CiSource) {
    this.source = value;
    this.ref = '';
  }
  @actionBound setRef(value: string) {
    this.ref = value;
  }
  @actionBound setJob(value: string) {
    this.job = value;
  }
  @actionBound toggle(event: CiEvent) {
    if (!this.options.some((value) => value === event)) return;
    const any = this.isJob ? 'finished' : 'changed';
    if (this.events.includes(event))
      this.events = this.events.filter((current) => current !== event);
    else if (event === any)
      this.events = this.events.includes('started') ? ['started', any] : [any];
    else
      this.events = [
        ...this.events.filter(
          (current) => event === 'started' || current !== any,
        ),
        event,
      ];
  }
}
