import { observer } from 'mobx-react-lite';
import type { PipelineGraphVM } from '../../../model/graph/graph-view';

export const PipelineDependencyLines = observer(
  ({ model }: { model: PipelineGraphVM }) => {
    const { highlighted } = model;
    return (
      <svg className="pipeline-graph-dependency-lines" aria-hidden="true">
        {model.paths.map(({ from, to, path }) => {
          const active = highlighted.has(from) && highlighted.has(to);
          return (
            (model.payload.details.showDependencies || active) && (
              <path key={`${from}/${to}`} d={path} data-active={active} />
            )
          );
        })}
      </svg>
    );
  },
);
