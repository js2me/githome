import { observer } from 'mobx-react-lite';
import { type MessageKey, t } from '@/shared/lib/i18n';
import {
  type CommandPaletteVM,
  type PaletteScope,
  paletteScopes,
} from '../../../model/command-palette/vm';

const labels: Record<PaletteScope, MessageKey> = {
  all: 'palette.scopeAll',
  projects: 'home.projects',
  requests: 'common.mergeRequests',
  actions: 'palette.scopeActions',
};

export const PaletteScopes = observer(
  ({ model }: { model: CommandPaletteVM }) => (
    <div
      className="palette-scopes"
      role="radiogroup"
      aria-label={t('palette.scopes')}
      aria-controls="palette-results"
      onKeyDown={(event) => {
        if (
          event.nativeEvent.isComposing ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
        )
          return;
        event.preventDefault();
        model.moveScope(event.key === 'ArrowRight' ? 1 : -1);
        event.currentTarget
          .querySelectorAll('button')
          [paletteScopes.indexOf(model.scope)]?.focus();
      }}
    >
      {paletteScopes.map((scope) => (
        <button
          key={scope}
          type="button"
          role="radio"
          aria-checked={model.scope === scope}
          tabIndex={model.scope === scope ? 0 : -1}
          onClick={() => {
            model.setScope(scope);
            model.input.current?.focus();
          }}
        >
          {t(labels[scope])}
        </button>
      ))}
    </div>
  ),
);
