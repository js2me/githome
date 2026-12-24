import { mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import './icon.css';
export function AiAgentIcon(_props: { className?: string; active?: boolean }) {
  const _values = mergeProps(
    {
      active: false,
    },
    _props,
  );
  return (
    <svg
      aria-hidden="true"
      class={cn('ai-agent-icon', _values.className)}
      data-ai-agent-icon=""
      data-active={_values.active || undefined}
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path
        class="ai-agent-icon-star"
        d="M10.8 3.2c.28 0 .52.2.58.47 1.12 4.68 2.37 5.93 7.05 7.05a.59.59 0 0 1 0 1.16c-4.68 1.12-5.93 2.37-7.05 7.05a.59.59 0 0 1-1.16 0c-1.12-4.68-2.37-5.93-7.05-7.05a.59.59 0 0 1 0-1.16c4.68-1.12 5.93-2.37 7.05-7.05.06-.27.3-.47.58-.47Z"
      />
      <path
        class="ai-agent-icon-glint"
        d="M19.8 15.75c.2 0 .37.14.41.34.34 1.6.71 1.97 2.31 2.31a.42.42 0 0 1 0 .82c-1.6.34-1.97.71-2.31 2.31a.42.42 0 0 1-.82 0c-.34-1.6-.71-1.97-2.31-2.31a.42.42 0 0 1 0-.82c1.6-.34 1.97-.71 2.31-2.31.04-.2.21-.34.41-.34Z"
      />
    </svg>
  );
}
