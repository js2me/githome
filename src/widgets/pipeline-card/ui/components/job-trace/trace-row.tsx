import { ChevronDown } from '@/shared/lib/solid/icons';
import type { TraceLine, TraceSection } from '../../../model/job-trace/parse';
import { TraceLineContent } from './line-content';

const formatDuration = (seconds: number) => {
  const pad = (part: number) => String(part).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${pad(hours)}:` : ''}${pad(minutes)}:${pad(seconds % 60)}`;
};
export function TraceRow(props: {
  line: TraceLine;
  search: RegExp | null;
  collapsed: boolean;
  onToggle: (section: TraceSection) => void;
}) {
  return (
    <div
      class="job-trace-row"
      data-tone={props.line.section ? 'section' : props.line.tone}
    >
      <span class="job-trace-gutter">
        {props.line.section && (
          <button
            type="button"
            class="job-trace-toggle"
            aria-expanded={!props.collapsed}
            aria-label={props.line.text}
            disabled={props.search !== null}
            onClick={() => props.onToggle(props.line.section!)}
          >
            <ChevronDown aria-hidden="true" />
          </button>
        )}
        <span class="job-trace-number" aria-hidden="true">
          {props.line.number}
        </span>
      </span>
      <span class="job-trace-text">
        <TraceLineContent line={props.line} search={props.search} />
      </span>
      {props.line.section?.duration !== undefined && (
        <span class="job-trace-duration">
          {formatDuration(props.line.section.duration)}
        </span>
      )}
    </div>
  );
}
