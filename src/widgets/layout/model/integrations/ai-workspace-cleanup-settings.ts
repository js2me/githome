import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  AI_CLEANUP_MAX_DAYS,
  type AiCleanupPreferences,
  type AiCleanupSettings,
  type GitHomeAiApi,
} from '@/shared/lib/ai/types';

type CleanupApi = Pick<
  GitHomeAiApi,
  'getCleanupSettings' | 'setCleanupSettings'
>;

const parseDays = (value: string) => {
  const days = Number(value);
  return /^\d+$/.test(value) &&
    Number.isSafeInteger(days) &&
    days >= 1 &&
    days <= AI_CLEANUP_MAX_DAYS
    ? days
    : undefined;
};

export class AiWorkspaceCleanupSettings {
  @observableRef accessor settings: AiCleanupSettings | undefined;
  @observable accessor intervalDays = '';
  @observable accessor maxIdleDays = '';
  @observable accessor loading = false;
  @observable accessor saving = false;
  @observable accessor error: 'load' | 'save' | undefined;

  constructor(
    private readonly desktop: Partial<CleanupApi> | undefined = globalThis
      .window?.githomeAi,
  ) {}

  get available() {
    return (
      typeof this.desktop?.getCleanupSettings === 'function' &&
      typeof this.desktop?.setCleanupSettings === 'function'
    );
  }

  @computed get changed() {
    return Boolean(
      this.settings &&
        (this.intervalDays !== String(this.settings.intervalDays) ||
          this.maxIdleDays !== String(this.settings.maxIdleDays)),
    );
  }

  @computed get validDays() {
    return (
      parseDays(this.intervalDays) !== undefined &&
      parseDays(this.maxIdleDays) !== undefined
    );
  }

  @computed get canSave() {
    return this.changed && this.validDays && !this.saving && !this.loading;
  }

  @actionBound setIntervalDays(value: string) {
    this.intervalDays = value;
  }

  @actionBound setMaxIdleDays(value: string) {
    this.maxIdleDays = value;
  }

  @actionBound async load() {
    if (!this.available || this.loading || this.saving) return;
    this.loading = true;
    this.error = undefined;
    try {
      const settings = await this.desktop?.getCleanupSettings?.();
      if (settings)
        runInAction(() => this.applySettings(settings, this.changed));
    } catch {
      runInAction(() => {
        this.error = 'load';
      });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  @actionBound async setEnabled(enabled: boolean) {
    const { settings } = this;
    if (!settings || enabled === settings.enabled) return;
    await this.save(
      {
        enabled,
        intervalDays: settings.intervalDays,
        maxIdleDays: settings.maxIdleDays,
      },
      true,
    );
  }

  @actionBound async saveDays() {
    const { settings } = this;
    if (!settings || !this.canSave) return;
    const intervalDays = parseDays(this.intervalDays);
    const maxIdleDays = parseDays(this.maxIdleDays);
    if (intervalDays === undefined || maxIdleDays === undefined) return;
    await this.save(
      { enabled: settings.enabled, intervalDays, maxIdleDays },
      false,
    );
  }

  @actionBound private async save(
    settings: AiCleanupPreferences,
    preserveDraft: boolean,
  ) {
    if (!this.available || this.loading || this.saving) return;
    this.saving = true;
    this.error = undefined;
    try {
      const saved = await this.desktop?.setCleanupSettings?.(settings);
      if (saved) runInAction(() => this.applySettings(saved, preserveDraft));
    } catch {
      runInAction(() => {
        this.error = 'save';
      });
    } finally {
      runInAction(() => {
        this.saving = false;
      });
    }
  }

  private applySettings(settings: AiCleanupSettings, preserveDraft: boolean) {
    this.settings = settings;
    if (preserveDraft) return;
    this.intervalDays = String(settings.intervalDays);
    this.maxIdleDays = String(settings.maxIdleDays);
  }
}
