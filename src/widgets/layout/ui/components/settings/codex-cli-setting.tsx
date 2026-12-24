import { CODEX_SYSTEM_PROMPT_LIMIT } from '@/shared/lib/ai/types';
import { t } from '@/shared/lib/i18n';
import type { CodexCliSettings } from '../../../model/integrations/codex-cli-settings';
import { AiWorkspaceCleanupSetting } from './ai-workspace-cleanup-setting';
import { CodexTaskSetting } from './codex-task-setting';
export const CodexCliSetting = ({ model }: { model: CodexCliSettings }) => {
  return (
    <section aria-labelledby="settings-integrations">
      <h3 id="settings-integrations" class="font-semibold text-lg">
        {t('settings.integrations')}
      </h3>
      <p class="mt-1 mb-5 text-fg-muted text-sm">
        {t('settings.codexDescription')}
      </p>
      <div class="glass-panel divide-y divide-border-default rounded-xl">
        <label class="flex items-center justify-between gap-3 px-4 py-4">
          <span class="font-semibold text-sm">{t('settings.codexEnable')}</span>
          <input
            type="checkbox"
            class="size-4 shrink-0 accent-brand"
            checked={model.enabled}
            onChange={(event) => model.setEnabled(event.target.checked)}
          />
        </label>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 text-sm">
          <button
            type="button"
            class="glass-control rounded-lg px-3 py-2 font-semibold"
            disabled={model.checking || model.loadingModels}
            onClick={() => void model.check()}
          >
            {t(
              model.checking ? 'settings.codexChecking' : 'settings.codexCheck',
            )}
          </button>
          <p class="text-fg-muted" role="status" aria-live="polite">
            {model.failed && t('settings.codexCheckFailed')}
            {!model.checking &&
              model.status?.loggedIn &&
              t('settings.codexReady')}
            {!model.checking &&
              !model.failed &&
              model.status?.installed &&
              !model.status.loggedIn && (
                <>
                  {t('settings.codexSignInHint')}{' '}
                  <code class="font-mono">codex login</code>
                </>
              )}
            {!model.checking &&
              model.status &&
              !model.status.installed &&
              t('settings.codexNotFound')}
            {!model.checking && model.status?.version && (
              <span class="ms-2 font-mono">{model.status.version}</span>
            )}
          </p>
        </div>
        <label class="grid gap-1 px-4 py-4">
          <span class="font-semibold text-sm">
            {t('settings.codexSystemPrompt')}
          </span>
          <textarea
            class="glass-input mt-1 min-w-0 resize-y rounded-lg px-3 py-2 text-sm"
            aria-describedby="settings-codex-system-prompt-description"
            rows={3}
            maxLength={CODEX_SYSTEM_PROMPT_LIMIT}
            value={model.systemPrompt}
            onInput={(event) => model.setSystemPrompt(event.target.value)}
          />
          <span
            id="settings-codex-system-prompt-description"
            class="text-fg-muted text-xs"
          >
            {t('settings.codexSystemPromptDescription')}
          </span>
        </label>
        <div class="grid gap-3 px-4 py-4">
          <div>
            <h4 class="font-semibold text-sm">{t('settings.codexModels')}</h4>
            <p class="mt-1 text-fg-muted text-xs">
              {t('settings.codexModelsDescription')}
            </p>
          </div>
          <CodexTaskSetting task="discuss" model={model} />
          <CodexTaskSetting task="search" model={model} />
          <div class="text-fg-muted text-xs empty:hidden" role="status">
            {model.loadingModels && t('settings.codexLoadingModels')}
            {model.modelsFailed && t('settings.codexModelsFailed')}
            {!model.loadingModels &&
              model.models?.length === 0 &&
              t('settings.codexNoModels')}
          </div>
        </div>
        <AiWorkspaceCleanupSetting model={model.workspaceCleanup} />
      </div>
    </section>
  );
};
