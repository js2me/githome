import type { Definition } from '@/shared/lib/code-navigation/core/types';
export function DefinitionList({
  choices,
  select,
}: {
  choices: Definition[];
  select: (choice: Definition) => void;
}) {
  return (
    <div className="grid overflow-auto">
      {choices.map((choice) => (
        <button
          type="button"
          className="px-3 py-2 text-left font-mono text-xs hover:bg-info-surface"
          key={JSON.stringify(choice)}
          onClick={() => select(choice)}
        >
          {choice.name} · {choice.path}:{choice.range.start.line}
        </button>
      ))}
    </div>
  );
}
