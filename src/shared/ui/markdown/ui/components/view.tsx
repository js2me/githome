import { withPropsViewModel } from 'mobx-view-model-solid';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';
import '../../../gitlab-markdown/ui/styles.css';
import '../styles.css';
import { MarkdownVM } from '../../model/vm';
export const MarkdownView = withPropsViewModel(MarkdownVM, ({ model }) => {
  return (
    <>
      {model.payload.text.trim() ? (
        <div
          ref={(element) => bindElement(element, () => model.container)}
          class={cn(
            'gitlab-markdown portable-markdown',
            model.payload.italic && 'text-slate-500 italic dark:text-slate-400',
            model.payload.className,
          )}
        />
      ) : null}
    </>
  );
});
