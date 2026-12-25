import { withPropsViewModel } from 'mobx-view-model-solid';
import { Match, Show, Switch } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { bindElement } from '@/shared/lib/solid/dom';
import { Markdown } from '@/shared/ui/markdown/ui';
import { GitlabMarkdownVM } from '../model/vm';
import './styles.css';
export const GitLabMarkdown = withPropsViewModel(
  GitlabMarkdownVM,
  ({ model }) => {
    return (
      <Show when={model.payload.text.trim()}>
        <Switch
          fallback={
            <div
              ref={(element) => bindElement(element, () => model.container)}
              class={cn(
                'gitlab-markdown min-w-0 max-w-full',
                model.payload.italic &&
                  'text-slate-500 italic dark:text-slate-400',
                model.payload.className,
              )}
            />
          }
        >
          <Match when={!model.hasScope || model.hasError}>
            <Markdown
              text={model.payload.text}
              className={model.payload.className}
              italic={model.payload.italic}
            />
          </Match>
          <Match when={model.html === null}>
            <div
              class={cn(
                'animate-pulse rounded-md bg-slate-100 text-slate-400 text-sm dark:bg-slate-800',
                model.payload.className,
              )}
            >
              &nbsp;
            </div>
          </Match>
        </Switch>
      </Show>
    );
  },
);
