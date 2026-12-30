import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, onCleanup } from 'solid-js';
import { renderMermaidDiagrams } from '@/shared/lib/markdown/mermaid/render-diagrams';
import { FilesPageVM } from '../../../model/vm';

export function MermaidPreview(props: { content: string }) {
  const model = useViewModel(FilesPageVM);
  let root!: HTMLDivElement;
  createEffect(() => {
    const controller = new AbortController();
    const pre = document.createElement('pre');
    pre.className = 'language-mermaid';
    pre.textContent = props.content;
    root.replaceChildren(pre);
    renderMermaidDiagrams(
      root,
      model.globals.stores.theme.isDark,
      controller.signal,
    );
    onCleanup(() => controller.abort());
  });
  return (
    <div
      class="gitlab-markdown min-w-0 max-w-full"
      ref={root}
      data-preview-mermaid
    />
  );
}
