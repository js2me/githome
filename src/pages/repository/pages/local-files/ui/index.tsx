import { withPropsViewModel } from 'mobx-view-model-react';
import { checkoutLabel } from '@/features/local-copies/model/context';
import { t } from '@/shared/lib/i18n';
import { HighlightedSourceCode } from '@/shared/ui/highlighted-source-code/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { LocalFilesVM } from '../model/vm';
import { LocalTreeNode } from './components/tree-node';

export const LocalFiles = withPropsViewModel(LocalFilesVM, ({ model }) => (
  <section aria-label={t('localCopies.files')} className="grid min-w-0 gap-3">
    <header className="glass-panel flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg p-3">
      <div className="grid min-w-0 gap-1">
        <h2 className="font-semibold text-sm">{t('localCopies.files')}</h2>
        {model.checkout && (
          <p
            className="truncate font-mono text-xs"
            title={model.checkout.entry.path}
          >
            {`${model.checkout.entry.path} · ${checkoutLabel(model.checkout.branch, model.checkout.head)}`}
          </p>
        )}
      </div>
      <button
        type="button"
        className="glass-control rounded-md px-2 py-1 text-xs"
        disabled={model.loading}
        onClick={model.refresh}
      >
        {t('localCopies.refresh')}
      </button>
    </header>
    {model.error && <StatusMessage error>{model.error}</StatusMessage>}
    {model.loading && !model.checkout && (
      <StatusMessage>{t('localCopies.loading')}</StatusMessage>
    )}
    {model.checkout && (
      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <aside className="glass-panel min-w-0 self-start rounded-lg p-2">
          {model.tree.length > 0 ? (
            <ul className="grid gap-0.5">
              {model.tree.map((node) => (
                <LocalTreeNode
                  key={`${Boolean(node.children)}:${node.path}`}
                  node={node}
                  model={model}
                />
              ))}
            </ul>
          ) : (
            <StatusMessage>{t('files.noFilesFound')}</StatusMessage>
          )}
        </aside>
        <article className="glass-panel min-w-0 overflow-auto rounded-lg p-3">
          {model.file && (
            <h3 className="mb-2 break-all font-mono text-xs">{model.file}</h3>
          )}
          {!model.file && (
            <StatusMessage>{t('files.selectAFileOnTheLeftTo')}</StatusMessage>
          )}
          {model.fileLoading && (
            <StatusMessage>{t('files.loadingFile')}</StatusMessage>
          )}
          {model.fileError && (
            <StatusMessage error>{model.fileError}</StatusMessage>
          )}
          {model.content &&
            (model.content.kind === 'text' ? (
              <HighlightedSourceCode
                filePath={model.file}
                content={model.content.text}
              />
            ) : (
              <StatusMessage>
                {t(`localCopies.file.${model.content.kind}`)}
              </StatusMessage>
            ))}
        </article>
      </div>
    )}
  </section>
));
