import { useViewModel } from 'mobx-view-model-solid';
import { createResource, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { StaticKind } from '../../../model/previews/kind';
import { loadStaticPreview } from '../../../model/previews/load';
import { FilesPageVM } from '../../../model/vm';
import { GeoPreview } from './geojson';
import { MermaidPreview } from './mermaid';
import { NotebookPreview } from './notebook';
import { ApiPreview } from './openapi';
import './preview.css';

export function StaticPreview(props: {
  kind: StaticKind;
  name: string;
  text: string;
}) {
  const model = useViewModel(FilesPageVM);
  let controller: AbortController | undefined;
  onCleanup(() => controller?.abort());
  const [data] = createResource(
    () =>
      ({
        kind: props.kind,
        name: props.name,
        text: props.text,
        scope: model.markupSource,
      }) as const,
    async (input) => {
      controller?.abort();
      controller = new AbortController();
      return loadStaticPreview({ ...input, signal: controller.signal });
    },
  );
  return (
    <div class="repository-static-preview">
      <Show
        when={!data.loading && data()}
        keyed
        fallback={
          <p role="status" class="gh-hint">
            {t('common.loading')}
          </p>
        }
      >
        {(file) => {
          switch (file.type) {
            case 'markup':
              return (
                <div
                  class="repository-static-markdown"
                  data-preview-markup
                  ref={(node) => node.replaceChildren(file.fragment)}
                />
              );
            case 'notebook':
              return <NotebookPreview data={file} />;
            case 'geojson':
              return <GeoPreview data={file} />;
            case 'mermaid':
              return <MermaidPreview content={file.content} />;
            case 'openapi':
              return (
                <ApiPreview
                  data={file}
                  operationIds={!!model.globals.query.data.displayOperationId}
                />
              );
            case 'error':
              return (
                <div class="grid justify-items-start gap-3" data-preview-error>
                  <p role="status" class="gh-hint">
                    {t(file.message)}
                  </p>
                  <button
                    type="button"
                    class="gh-btn"
                    onClick={model.toggleFileSource}
                  >
                    {t('preview.showSource')}
                  </button>
                </div>
              );
          }
        }}
      </Show>
    </div>
  );
}
