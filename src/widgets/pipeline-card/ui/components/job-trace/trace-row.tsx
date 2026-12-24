import { ChevronDown } from '@/shared/lib/solid/icons';
import type { TraceLine, TraceSection } from '../../../model/job-trace/parse';
import { TraceLineContent } from './line-content';

const formatDuration = (seconds: number) => {
  const pad = (part: number) => String(part).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${pad(hours)}:` : ''}${pad(minutes)}:${pad(seconds % 60)}`;
};
export const TraceRow = function TraceRow(_props: {
  line: TraceLine;
  search: RegExp | null;
  collapsed: boolean;
  onToggle: (section: TraceSection) => void;
}) {
  return (
    <div
      class="job-trace-row"
      data-tone={_props.line.section ? 'section' : _props.line.tone}
    >
      <span class="job-trace-gutter">
        {_props.line.section && (
          <button
            type="button"
            class="job-trace-toggle"
            aria-expanded={!_props.collapsed}
            aria-label={_props.line.text}
            disabled={_props.search !== null}
            onClick={() => _props.onToggle(_props.line.section!)}
          >
            <ChevronDown aria-hidden="true" />
          </button>
        )}
        <span class="job-trace-number" aria-hidden="true">
          {_props.line.number}
        </span>
      </span>
      <span class="job-trace-text">
        <TraceLineContent line={_props.line} search={_props.search} />
      </span>
      {_props.line.section?.duration !== undefined && (
        <span class="job-trace-duration">
          {formatDuration(_props.line.section.duration)}
        </span>
      )}
    </div>
  );
};
