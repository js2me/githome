import type { Definition } from '@/shared/lib/code-navigation/core/types';
export function DefinitionList(props: {
  choices: Definition[];
  select: (choice: Definition) => void;
}) {
  return (
    <div class="grid overflow-auto">
      {props.choices.map((choice) => (
        <button
          type="button"
          class="px-3 py-2 text-left font-mono text-xs hover:bg-info-surface"
          onClick={() => props.select(choice)}
        >
          {choice.name} · {choice.path}:{choice.range.start.line}
        </button>
      ))}
    </div>
  );
}
