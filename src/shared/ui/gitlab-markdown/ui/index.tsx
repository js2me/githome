import { withPropsViewModel } from 'mobx-view-model-solid';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';
import { Markdown } from '@/shared/ui/markdown/ui';
import { GitlabMarkdownVM } from '../model/vm';
import './styles.css';
export const GitLabMarkdown = withPropsViewModel(
  GitlabMarkdownVM,
  ({ model }) => {
    return (
      <>
        {(() => {
          if (!model.payload.text.trim()) {
            return null;
          }
          if (!model.hasScope || model.hasError) {
            return (
              <Markdown
                text={model.payload.text}
                className={model.payload.className}
                italic={model.payload.italic}
              />
            );
          }
          if (model.html === null) {
            return (
              <div
                class={cn(
                  'animate-pulse rounded-md bg-slate-100 text-slate-400 text-sm dark:bg-slate-800',
                  model.payload.className,
                )}
              >
                &nbsp;
              </div>
            );
          }
          return (
            <div
              ref={(element) => bindElement(element, () => model.container)}
              class={cn(
                'gitlab-markdown min-w-0 max-w-full',
                model.payload.italic &&
                  'text-slate-500 italic dark:text-slate-400',
                model.payload.className,
              )}
            />
          );
        })()}
      </>
    );
  },
);
