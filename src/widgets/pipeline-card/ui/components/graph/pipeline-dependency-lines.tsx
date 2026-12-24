import type { PipelineGraphVM } from '../../../model/graph/graph-view';
export const PipelineDependencyLines = ({
  model,
}: {
  model: PipelineGraphVM;
}) => {
  return (
    <svg class="pipeline-graph-dependency-lines" aria-hidden="true">
      {model.paths.map(({ from, to, path }) => {
        const active = model.highlighted.has(from) && model.highlighted.has(to);
        return (
          (model.payload.details.showDependencies || active) && (
            <path d={path} data-active={active} />
          )
        );
      })}
    </svg>
  );
};
