import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  codexEnabledKey,
  getCodexSelection,
  getCodexSystemPrompt,
  setCodexSelection,
  setCodexSystemPrompt,
} from '@/shared/lib/ai/preferences';
import type {
  AiTask,
  CodexModel,
  CodexStatus,
  GitHomeAiApi,
} from '@/shared/lib/ai/types';
import { AiWorkspaceCleanupSettings } from './ai-workspace-cleanup-settings';

type CodexSettingsApi = Pick<GitHomeAiApi, 'status' | 'models'>;

export class CodexCliSettings {
  readonly workspaceCleanup = new AiWorkspaceCleanupSettings();

  @observableRef accessor status: CodexStatus | undefined;
  @observableRef accessor models: readonly CodexModel[] | undefined;
  @observable accessor checking = false;
  @observable accessor failed = false;
  @observable accessor loadingModels = false;
  @observable accessor modelsFailed = false;

  constructor(
    private readonly desktop: CodexSettingsApi | undefined = globalThis.window
      ?.githomeAi,
  ) {}

  get available() {
    return Boolean(this.desktop);
  }

  get enabled() {
    return codexEnabledKey.value;
  }

  @actionBound
  setEnabled(enabled: boolean) {
    codexEnabledKey.value = enabled;
  }

  get systemPrompt() {
    return getCodexSystemPrompt();
  }

  @actionBound
  setSystemPrompt(value: string) {
    setCodexSystemPrompt(value);
  }

  getSelection(task: AiTask) {
    return getCodexSelection(task);
  }

  getReasoningModel(task: AiTask) {
    const { model } = this.getSelection(task);
    return this.models?.find((item) =>
      model ? item.id === model : item.isDefault,
    );
  }

  @actionBound
  setModel(task: AiTask, id: string) {
    const next = this.models?.find((model) => model.id === id);
    if (id && !next) return;

    const { effort } = this.getSelection(task);
    const reasoningModel =
      next ?? this.models?.find((model) => model.isDefault);
    setCodexSelection(task, {
      model: next?.id,
      effort:
        effort && reasoningModel?.reasoningEfforts.includes(effort)
          ? effort
          : undefined,
    });
  }

  @actionBound
  setEffort(task: AiTask, value: string) {
    const effort = this.getReasoningModel(task)?.reasoningEfforts.find(
      (item) => item === value,
    );
    if (value && !effort) return;
    const { model } = this.getSelection(task);
    setCodexSelection(task, { model, effort });
  }

  @actionBound
  async check() {
    if (!this.desktop || this.checking || this.loadingModels) return;
    this.checking = true;
    this.failed = false;
    this.modelsFailed = false;
    try {
      const status = await this.desktop.status();
      runInAction(() => {
        this.status = status;
        this.failed = Boolean(status.installed && status.error);
      });
    } catch {
      runInAction(() => {
        this.status = undefined;
        this.failed = true;
      });
    } finally {
      runInAction(() => {
        this.checking = false;
      });
    }

    if (this.status?.installed && !this.failed) await this.loadModels();
    else
      runInAction(() => {
        this.models = undefined;
      });
  }

  @actionBound
  private async loadModels() {
    if (!this.desktop) return;
    this.loadingModels = true;
    try {
      const models = await this.desktop.models();
      runInAction(() => {
        this.models = models;
      });
    } catch {
      runInAction(() => {
        this.models = undefined;
        this.modelsFailed = true;
      });
    } finally {
      runInAction(() => {
        this.loadingModels = false;
      });
    }
  }
}
