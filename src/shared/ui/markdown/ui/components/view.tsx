import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import '../../../gitlab-markdown/ui/styles.css';
import '../styles.css';
import { MarkdownVM } from '../../model/vm';

export const MarkdownView = withPropsViewModel(MarkdownVM, ({ model }) =>
  model.payload.text.trim() ? (
    <div
      ref={model.container}
      className={cn(
        'gitlab-markdown portable-markdown',
        model.payload.italic && 'text-slate-500 italic dark:text-slate-400',
        model.payload.className,
      )}
    />
  ) : null,
);
