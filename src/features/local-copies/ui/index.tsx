import { Folder, Plus, Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { checkoutLabel } from '../model/context';
import { LocalCopiesVM } from '../model/vm';
import { ForgetCopyDialog } from './components/forget-copy-dialog';

export const LocalCopies = withPropsViewModel(LocalCopiesVM, ({ model }) => (
  <section
    className="glass-panel min-w-0 rounded-lg"
    aria-label={t('localCopies.title')}
  >
    <header className="flex items-center justify-between gap-3 border-[var(--glass-border)] border-b px-4 py-2.5">
      <h3 className="flex items-center gap-2 font-semibold text-sm">
        <Folder className="size-4 text-fg-muted" aria-hidden />
        {t('localCopies.title')}
      </h3>
      <div className="flex flex-wrap justify-end gap-1.5">
        {model.canClone && (
          <button
            className="glass-control rounded-md px-2 py-1 text-xs"
            type="button"
            disabled={model.busy}
            onClick={model.clone}
          >
            {t(model.cloning ? 'localCopies.cloning' : 'localCopies.clone')}
          </button>
        )}
        <button
          className="glass-control inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
          type="button"
          disabled={model.busy}
          onClick={model.add}
        >
          <Plus className="size-3" aria-hidden />
          {t('localCopies.add')}
        </button>
      </div>
    </header>
    <div className="grid gap-2 p-3">
      {model.error && <StatusMessage error>{model.error}</StatusMessage>}
      {model.loadingMessage && (
        <StatusMessage>{model.loadingMessage}</StatusMessage>
      )}
      {!model.busy && !model.rows.length && !model.error && (
        <p className="px-1 text-fg-muted text-sm">{t('localCopies.empty')}</p>
      )}
      {model.rows.map(({ entry, checkout, requests, error }) => (
        <div className="flex min-w-0 items-start gap-1" key={entry.id}>
          <button
            type="button"
            disabled={model.busy}
            onClick={() => void model.openEntry(entry)}
            className="glass-control grid min-w-0 flex-1 gap-1 rounded-md p-2 text-start text-sm"
          >
            <span className="truncate font-mono text-xs" title={entry.path}>
              {entry.path}
            </span>
            {checkout && (
              <span className="truncate text-fg-muted text-xs">
                {checkoutLabel(checkout.branch, checkout.head)}
              </span>
            )}
            {requests?.length === 1 && (
              <span
                className="truncate text-xs"
                title={requests[0].title}
              >{`!${requests[0].iid} · ${requests[0].title}`}</span>
            )}
            {(requests?.length ?? 0) > 1 && (
              <span className="text-xs">
                {t('localCopies.multipleRequests')}
              </span>
            )}
            {error && <span className="text-fg-muted text-xs">{error}</span>}
          </button>
          <button
            type="button"
            disabled={model.busy}
            onClick={() => model.requestForget(entry)}
            className="glass-control grid size-7 shrink-0 place-items-center rounded-md"
            title={t('localCopies.forget')}
            aria-label={t('localCopies.forget')}
          >
            <Xmark className="size-3" aria-hidden />
          </button>
        </div>
      ))}
      {model.choices && (
        <div className="grid gap-2 rounded-md border border-[var(--glass-border)] p-2 text-sm">
          {model.choices.error ? (
            <StatusMessage error>{model.choices.error}</StatusMessage>
          ) : (
            <p>{t('localCopies.multipleRequests')}</p>
          )}
          {model.choices.requests?.map((request) => (
            <button
              type="button"
              key={request.iid}
              className="glass-control rounded-md p-2 text-start text-xs"
              onClick={() => {
                const id = model.choices?.entry.id;
                if (id) model.openRequest(request, id);
              }}
            >
              {`!${request.iid} · ${request.title}`}
            </button>
          ))}
          <div className="flex gap-2">
            {model.choices.checkout && (
              <button
                type="button"
                className="glass-control rounded-md px-2 py-1 text-xs"
                onClick={() =>
                  model.choices && void model.openFiles(model.choices.entry)
                }
              >
                {t('localCopies.openFiles')}
              </button>
            )}
            <button
              type="button"
              className="glass-control rounded-md px-2 py-1 text-xs"
              onClick={model.dismissChoices}
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </div>
    <ForgetCopyDialog model={model} />
  </section>
));
