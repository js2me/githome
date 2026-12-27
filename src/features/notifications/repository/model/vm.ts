import { actionBound, computed, observable, observableRef } from '@xmob/core';
import {
  type CiRule,
  emptySubscription,
  type MergeEvent,
  type MergeScope,
  type Subscription,
  sameProject,
} from '@/entities/notifications/model/subscription';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { t } from '@/shared/lib/i18n';
import { CiRuleEditor } from './ci-rule';

export class RepositoryNotificationsVM extends WorkspaceVM<{
  projectId: number;
}> {
  @observableRef accessor editor: CiRuleEditor | undefined;
  @observable private accessor scope: MergeScope = 'all';
  @computed get subscription(): Subscription | undefined {
    const { settings, notifications, repository } = this.globals.stores;
    const connection = settings.activeConnection;
    if (!connection) return undefined;
    const { projectId } = this.payload;
    const stored = notifications.projects.find((item) =>
      sameProject(item, connection, projectId),
    );
    if (stored) return stored;
    const project = repository.project;
    if (!project || project.id !== projectId) return undefined;
    return {
      ...emptySubscription(connection, projectId, project.path_with_namespace),
      scope: this.scope,
    };
  }

  @actionBound enable() {
    const store = this.globals.stores.notifications;
    if (store.state?.permission === 'denied') void store.settingsPage();
    else void store.setEnabled(true);
  }

  @actionBound setScope(scope: MergeScope) {
    this.scope = scope;
    if (this.subscription)
      this.globals.stores.notifications.save({ ...this.subscription, scope });
  }
  @actionBound toggleEvent(event: MergeEvent) {
    const item = this.subscription;
    if (!item) return;
    this.scope = item.scope;
    this.globals.stores.notifications.save({
      ...item,
      events: item.events.includes(event)
        ? item.events.filter((value) => value !== event)
        : [...item.events, event],
    });
  }

  @actionBound edit(isJob: boolean, index = -1) {
    this.cancel();
    this.editor = new CiRuleEditor(
      isJob,
      index,
      this.subscription?.rules[index],
      this.globals,
      this.payload.projectId,
    );
  }
  @actionBound cancel() {
    this.editor?.dispose();
    this.editor = undefined;
  }
  @actionBound save() {
    const { subscription, editor } = this;
    if (!subscription || !editor?.valid) return;
    const rules = subscription.rules.slice();
    if (editor.index === -1) rules.push(editor.rule);
    else rules[editor.index] = editor.rule;
    this.globals.stores.notifications.save({ ...subscription, rules });
    this.cancel();
  }
  @actionBound remove(index: number) {
    const item = this.subscription;
    if (!item) return;
    this.cancel();
    this.globals.stores.notifications.save({
      ...item,
      rules: item.rules.filter((_, i) => i !== index),
    });
  }

  describe(rule: CiRule) {
    const scope = t(`notifications.source.${rule.source}`);
    const kind = t(
      rule.job ? 'notifications.jobRule' : 'notifications.pipelineRule',
    );
    return [kind, rule.job, scope, rule.ref].filter(Boolean).join(' · ');
  }

  override willMount() {
    const store = this.globals.stores.notifications;
    if (store.enabled) void store.refresh();
    if (store.platform?.kind === 'android')
      window.addEventListener('focus', store.refresh, {
        signal: this.unmountSignal,
      });
    this.unmountSignal.addEventListener('abort', this.cancel, { once: true });
  }
}
