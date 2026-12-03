import { ChevronDown } from '@gravity-ui/icons';
import { memo } from 'react';
import type { TraceLine, TraceSection } from '../../../model/job-trace/parse';
import { TraceLineContent } from './line-content';

const formatDuration = (seconds: number) => {
  const pad = (part: number) => String(part).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${pad(hours)}:` : ''}${pad(minutes)}:${pad(seconds % 60)}`;
};

export const TraceRow = memo(function TraceRow({
  line,
  search,
  collapsed,
  onToggle,
}: {
  line: TraceLine;
  search: RegExp | null;
  collapsed: boolean;
  onToggle: (section: TraceSection) => void;
}) {
  const { section } = line;

  return (
    <div className="job-trace-row" data-tone={section ? 'section' : line.tone}>
      <span className="job-trace-gutter">
        {section && (
          <button
            type="button"
            className="job-trace-toggle"
            aria-expanded={!collapsed}
            aria-label={line.text}
            disabled={search !== null}
            onClick={() => onToggle(section)}
          >
            <ChevronDown aria-hidden />
          </button>
        )}
        <span className="job-trace-number" aria-hidden>
          {line.number}
        </span>
      </span>
      <span className="job-trace-text">
        <TraceLineContent line={line} search={search} />
      </span>
      {section?.duration !== undefined && (
        <span className="job-trace-duration">
          {formatDuration(section.duration)}
        </span>
      )}
    </div>
  );
});
