import type { Definition } from '@/shared/lib/code-navigation/core/types';
export function DefinitionList(_props: {
  choices: Definition[];
  select: (choice: Definition) => void;
}) {
  return (
    <div class="grid overflow-auto">
      {_props.choices.map((choice) => (
        <button
          type="button"
          class="px-3 py-2 text-left font-mono text-xs hover:bg-info-surface"
          onClick={() => _props.select(choice)}
        >
          {choice.name} · {choice.path}:{choice.range.start.line}
        </button>
      ))}
    </div>
  );
}
