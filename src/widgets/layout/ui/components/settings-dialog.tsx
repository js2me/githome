import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { NotificationSettings } from '@/features/notifications/settings/ui';
import { cn } from '@/shared/lib/cn';
import {
  codeFontSizes,
  codeSyntaxThemeSettings,
} from '@/shared/lib/code-view-preferences';
import {
  setShowArchivedProjects,
  showArchivedProjects,
} from '@/shared/lib/gitlab/projects/visibility';
import { getLanguage, languages, setLanguage, t } from '@/shared/lib/i18n';
import {
  Bell,
  CircleArrowDown,
  Code,
  CodePullRequestCheck,
  Folder,
  Gear,
  Palette,
  Persons,
  PlugConnection,
  Xmark,
} from '@/shared/lib/solid/icons';
import { codeFonts } from '@/shared/lib/typography/model/code-font';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { RadioToggle } from '@/shared/ui/radio-toggle/ui';
import { LayoutVM } from '../../model/vm';
import { AppUpdatePanel } from './app-update-panel';
import { AccountsSettings } from './settings/accounts-settings';
import { AgentProxySetting } from './settings/agent-proxy/agent-proxy-setting';
import { CloneDirectorySetting } from './settings/clone-directory-setting';
import { CodexCliSetting } from './settings/codex-cli-setting';
import { ReviewSettings } from './settings/review-settings';
import { SystemLinksSetting } from './settings/system-links-setting';

const sidebarSides = [
  ['left', 'settings.sidebarLeft'],
  ['right', 'settings.sidebarRight'],
] as const;

const sections = [
  {
    id: 'appearance',
    labelKey: 'settings.appearance',
    Icon: Palette,
  },
  {
    id: 'code',
    labelKey: 'settings.codeView',
    Icon: Code,
  },
  {
    id: 'review',
    labelKey: 'review.review',
    Icon: CodePullRequestCheck,
  },
  {
    id: 'notifications',
    labelKey: 'notifications.title',
    Icon: Bell,
  },
  {
    id: 'accounts',
    labelKey: 'settings.accounts',
    Icon: Persons,
  },
  {
    id: 'localCopies',
    labelKey: 'localCopies.title',
    Icon: Folder,
  },
  {
    id: 'integrations',
    labelKey: 'settings.integrations',
    Icon: PlugConnection,
  },
  {
    id: 'updates',
    labelKey: 'settings.updates',
    Icon: CircleArrowDown,
  },
] as const;
const codeColorModes = [
  {
    mode: 'light',
    labelKey: 'settings.colorSchemeForLightTheme',
  },
  {
    mode: 'dark',
    labelKey: 'settings.colorSchemeForDarkTheme',
  },
] as const;
const iconButtonClassName =
  'glass-control grid size-9 shrink-0 place-items-center rounded-xl text-fg-muted';
export const SettingsDialog = () => {
  const model = useViewModel(LayoutVM);

  return (
    <>
      <button
        type="button"
        class="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl text-fg-muted hover:text-fg-default"
        aria-label={t('settings.title')}
        aria-haspopup="dialog"
        onClick={() => model.openSettings()}
      >
        <Gear className="size-[18px]" aria-hidden="true" />
      </button>

      <GlassDialog
        ref={model.appSettings.dialog}
        onClose={model.appSettings.handleClose}
        aria-labelledby="settings-title"
        className="h-[35rem] max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[860px] overflow-hidden p-0 sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]"
      >
        <div class="flex h-full min-h-0 flex-col">
          <header class="flex shrink-0 items-center justify-between gap-4 border-border-default border-b px-4 py-4 sm:px-6">
            <h2 id="settings-title" class="font-bold text-xl tracking-tight">
              {t('settings.title')}
            </h2>
            <button
              type="button"
              class={iconButtonClassName}
              aria-label={t('settings.closeSettings')}
              onClick={() => model.appSettings.dialog.current?.close()}
            >
              <Xmark className="size-[18px]" aria-hidden="true" />
            </button>
          </header>

          <div class="flex min-h-0 flex-1 flex-col sm:flex-row">
            <nav
              aria-label={t('settings.settingsSections')}
              class="grid max-h-[42%] shrink-0 grid-cols-2 gap-1 overflow-y-auto border-border-default border-b bg-[var(--glass-control)] p-2 sm:flex sm:max-h-full sm:w-48 sm:flex-col sm:border-r sm:border-b-0 sm:p-3 min-[430px]:grid-cols-3"
            >
              <For
                each={sections.filter(({ id }) => {
                  if (id === 'localCopies')
                    return model.appSettings.cloneDirectory.available;
                  if (id === 'integrations')
                    return (
                      model.appSettings.codex.available ||
                      model.appSettings.agentProxy.available
                    );
                  return true;
                })}
              >
                {({ id, labelKey, Icon }) => (
                  <button
                    type="button"
                    aria-current={
                      model.appSettings.section === id ? 'true' : undefined
                    }
                    class={cn(
                      'flex min-w-0 items-center justify-center gap-2 rounded-lg px-1 py-2 font-semibold text-xs transition sm:justify-start sm:px-3 sm:text-sm',
                      model.appSettings.section === id
                        ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
                        : 'text-fg-muted hover:bg-[var(--glass-hover)] hover:text-fg-default',
                    )}
                    onClick={() => model.setSettingsSection(id)}
                  >
                    <Icon
                      className="hidden size-4 shrink-0 min-[400px]:block"
                      aria-hidden="true"
                    />
                    {t(labelKey)}
                  </button>
                )}
              </For>
            </nav>

            <div class="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-7">
              {model.appSettings.section === 'appearance' && (
                <section aria-labelledby="settings-appearance">
                  <label class="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold text-sm">
                    {t('settings.language')}
                    <select
                      class="glass-input rounded-lg px-2.5 py-1.5 text-sm"
                      value={getLanguage()}
                      onChange={(event) => setLanguage(event.target.value)}
                    >
                      <For each={Object.entries(languages)}>
                        {([id, name]) => (
                          <option value={id} lang={id}>
                            {name}
                          </option>
                        )}
                      </For>
                    </select>
                  </label>
                  <label class="glass-panel mb-6 flex items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold text-sm">
                    {t('settings.showArchivedProjects')}
                    <input
                      type="checkbox"
                      checked={showArchivedProjects()}
                      onChange={(event) =>
                        setShowArchivedProjects(event.currentTarget.checked)
                      }
                    />
                  </label>
                  {model.appSettings.mobileSidebarSide && (
                    <div class="glass-panel mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 font-semibold text-sm">
                      <span aria-hidden="true">
                        {t('settings.projectSidebar')}
                      </span>
                      <RadioToggle
                        label={t('settings.projectSidebar')}
                        value={model.appSettings.mobileSidebarSide}
                        options={sidebarSides}
                        onChange={model.appSettings.setMobileSidebarSide}
                      />
                    </div>
                  )}
                  <h3 id="settings-appearance" class="font-semibold text-lg">
                    {t('settings.interfaceTheme')}
                  </h3>
                  <p class="mt-1 mb-5 text-fg-muted text-sm">
                    {t('settings.changesTheAppearanceOfTheAppAnd')}
                  </p>
                  <div
                    class="grid gap-2 sm:grid-cols-3"
                    role="group"
                    aria-label={t('settings.theme')}
                  >
                    <For each={model.appSettings.themeOptions}>
                      {({ id, labelKey, Icon }) => (
                        <button
                          type="button"
                          aria-pressed={model.appSettings.activeTheme === id}
                          class={cn(
                            'flex items-center gap-2 rounded-xl border px-3 py-3 text-left font-semibold text-sm sm:flex-col sm:items-start sm:py-4',
                            model.appSettings.activeTheme === id
                              ? 'border-[var(--glass-accent)] bg-[var(--glass-selected)] text-[var(--glass-accent)]'
                              : 'glass-control',
                          )}
                          onClick={() =>
                            model.appSettings.setThemePreference(id)
                          }
                        >
                          <Icon
                            className="size-5 shrink-0"
                            aria-hidden="true"
                          />
                          {t(labelKey)}
                        </button>
                      )}
                    </For>
                  </div>
                  <SystemLinksSetting model={model.appSettings} />
                </section>
              )}

              {model.appSettings.section === 'code' && (
                <section aria-labelledby="settings-code">
                  <h3 id="settings-code" class="font-semibold text-lg">
                    {t('settings.codeView')}
                  </h3>
                  <p class="mt-1 mb-5 text-fg-muted text-sm">
                    {t('settings.theseSettingsApplyToRepositoryFilesAnd')}
                  </p>
                  <div class="glass-panel divide-y divide-border-default rounded-xl">
                    <label class="flex flex-wrap items-center justify-between gap-3 px-4 py-4 font-semibold text-sm">
                      {t('settings.codeFont')}
                      <select
                        class="glass-input rounded-lg px-2.5 py-1.5 text-sm"
                        value={model.appSettings.codeFont}
                        onChange={(event) =>
                          model.appSettings.setCodeFont(event.target.value)
                        }
                      >
                        <For each={codeFonts}>
                          {({ id, label }) => (
                            <option value={id}>{label}</option>
                          )}
                        </For>
                      </select>
                    </label>
                    <label class="flex flex-wrap items-center justify-between gap-3 px-4 py-4 font-semibold text-sm">
                      {t('settings.fontSize')}
                      <select
                        class="glass-input rounded-lg px-2.5 py-1.5 text-sm"
                        value={model.appSettings.codeFontSize}
                        onChange={(event) => {
                          const size = codeFontSizes.find(
                            (option) => String(option) === event.target.value,
                          );
                          if (size) model.appSettings.setCodeFontSize(size);
                        }}
                      >
                        <For each={codeFontSizes}>
                          {(size) => <option value={size}>{size} px</option>}
                        </For>
                      </select>
                    </label>
                    <label class="flex items-center justify-between gap-3 px-4 py-4">
                      <span>
                        <span class="block font-semibold text-sm">
                          {t('settings.wrapLongLines')}
                        </span>
                        <span class="mt-1 block text-fg-muted text-sm">
                          {t(
                            'settings.showsLongLinesWithoutHorizontalScrolling',
                          )}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        class="size-4 shrink-0 accent-brand"
                        checked={model.appSettings.wrapSourceCode}
                        onChange={(event) =>
                          model.appSettings.setWrapSourceCode(
                            event.target.checked,
                          )
                        }
                      />
                    </label>
                    <For each={codeColorModes}>
                      {({ mode, labelKey }) => (
                        <label class="flex flex-wrap items-center justify-between gap-3 px-4 py-4 font-semibold text-sm">
                          {t(labelKey)}
                          <select
                            class="glass-input rounded-lg px-2.5 py-1.5 text-sm"
                            value={model.appSettings.getCodeSyntaxTheme(mode)}
                            onChange={(event) =>
                              model.appSettings.setCodeSyntaxTheme(
                                mode,
                                event.target.value,
                              )
                            }
                          >
                            <For each={codeSyntaxThemeSettings[mode].options}>
                              {({ id, label: themeLabel }) => (
                                <option value={id}>{themeLabel}</option>
                              )}
                            </For>
                          </select>
                        </label>
                      )}
                    </For>
                  </div>
                </section>
              )}

              {model.appSettings.section === 'review' && (
                <ReviewSettings model={model.appSettings} />
              )}

              {model.appSettings.section === 'notifications' &&
                model.appSettings.showing && (
                  <NotificationSettings onNavigate={model.appSettings.close} />
                )}
              {model.appSettings.section === 'accounts' && <AccountsSettings />}

              {model.appSettings.section === 'localCopies' && (
                <CloneDirectorySetting
                  model={model.appSettings.cloneDirectory}
                />
              )}

              {model.appSettings.section === 'integrations' &&
                model.appSettings.codex.available && (
                  <CodexCliSetting model={model.appSettings.codex} />
                )}

              {model.appSettings.section === 'integrations' &&
                model.appSettings.agentProxy.available && (
                  <AgentProxySetting model={model.appSettings.agentProxy} />
                )}

              {model.appSettings.section === 'updates' && (
                <AppUpdatePanel model={model.appSettings.updates} />
              )}
            </div>
          </div>
        </div>
      </GlassDialog>
    </>
  );
};
