import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { needsConfirmation } from '@/shared/api/gitlab/endpoints/projects/management';
import { t } from '@/shared/lib/i18n';
import { ChevronLeft } from '@/shared/lib/solid/icons';
import type { Navigate } from '../../../model/navigation/related';
import { ResourceVM } from '../../../model/vm';
import { ResourceFields } from '../fields/fields';
import { ImportFields } from '../fields/import';
import { ExportControls } from '../tools/export';
import { MirrorControls } from '../tools/mirrors';
import { PullControls } from '../tools/pull';
import { Confirmation } from './confirmation';
import { ActionList } from './list';

export function ActionPanel(props: { back: () => void; navigate: Navigate }) {
  const model = useViewModel(ResourceVM);
  return (
    <div class="resource-stack">
      {model.access.deletionDate && (
        <p class="gh-hint">
          {t('management.deletionDate', { date: model.access.deletionDate })}
        </p>
      )}
      <Show
        when={model.action}
        keyed
        fallback={<ActionList navigate={props.navigate} />}
      >
        {(action) => (
          <>
            <Show when={!model.payload.initialAction}>
              <header
                class="flex items-center gap-2"
                classList={{
                  'max-[681px]:hidden':
                    !!model.sections.length && model.panel === model.section,
                }}
              >
                <Show
                  when={model.sections.length && model.panel !== model.section}
                >
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm gh-btn-icon"
                    aria-label={t('forge.back')}
                    onClick={props.back}
                  >
                    <ChevronLeft aria-hidden="true" />
                  </button>
                </Show>
                <h3 class="font-semibold text-[15px]">
                  {t(`management.${action}`)}
                </h3>
              </header>
            </Show>
            {action === 'importGroup' || action === 'importProject' ? (
              <ImportFields />
            ) : action === 'pull' ? (
              <PullControls />
            ) : action === 'export' ? (
              <ExportControls />
            ) : action === 'mirrors' ? (
              <MirrorControls />
            ) : (
              <ResourceFields action={action} />
            )}
            {needsConfirmation(action) && <Confirmation />}
            {(action === 'star' ||
              action === 'unstar' ||
              action === 'restore' ||
              action === 'unarchive') && (
              <p>
                {t(`management.${action}Hint`, {
                  path: model.resource?.fullPath,
                })}
              </p>
            )}
          </>
        )}
      </Show>
    </div>
  );
}
