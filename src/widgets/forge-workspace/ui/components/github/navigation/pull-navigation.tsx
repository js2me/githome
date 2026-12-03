import { Magnifier, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { WorkbenchCommandTrigger } from '@/shared/ui/workbench/ui/components/command-trigger';
import type { GithubNavigation } from '../../../../model/github/navigation/inbox';

export const GithubPullNavigation = observer(
  ({ model }: { model: GithubNavigation }) => {
    const title = useId();
    return (
      <>
        <WorkbenchCommandTrigger onClick={model.openPalette} />
        <GlassDialog
          ref={model.dialog}
          className="command-palette"
          aria-labelledby={title}
        >
          <h2 id={title} className="sr-only">
            {t('palette.title')}
          </h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              model.submit();
            }}
          >
            <div className="palette-input-row">
              <Magnifier
                className="size-5 shrink-0 text-fg-muted"
                aria-hidden
              />
              <input
                ref={model.input}
                aria-label={t('forge.jumpToPullRequest')}
                placeholder={t('forge.jumpToPullRequest')}
                value={model.draft}
                onChange={(event) => model.setDraft(event.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              <button
                type="button"
                className="palette-close"
                aria-label={t('common.close')}
                onClick={() => model.dialog.current?.close()}
              >
                <Xmark className="size-4" aria-hidden />
              </button>
            </div>
            <div className="palette-body">
              <button
                type="submit"
                className="glass-control cursor-pointer rounded-md px-3 py-1.5 text-sm"
              >
                {t('forge.go')}
              </button>
            </div>
          </form>
        </GlassDialog>
      </>
    );
  },
);
