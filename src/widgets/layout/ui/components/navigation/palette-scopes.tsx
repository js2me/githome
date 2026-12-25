import { useViewModel } from 'mobx-view-model-solid';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { SearchScopes } from '@/shared/ui/search-scopes/ui';
import type {
  CommandPaletteVM,
  PaletteScope,
} from '../../../model/command-palette/vm';

const labels: Record<PaletteScope, MessageKey> = {
  all: 'palette.scopeAll',
  projects: 'home.projects',
  requests: 'common.mergeRequests',
  actions: 'palette.scopeActions',
  files: 'common.files',
  content: 'files.contents',
};
export const PaletteScopes = () => {
  const model = useViewModel<CommandPaletteVM>();

  return (
    <SearchScopes
      scopes={model.scopes}
      value={model.scope}
      labelFor={(scope) => t(labels[scope])}
      onChange={model.setScope}
      resultsId="palette-results"
      focusInput={() => model.input.current?.focus()}
    />
  );
};
