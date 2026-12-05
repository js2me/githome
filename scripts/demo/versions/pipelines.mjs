export function demoTagPipeline(tag, project, id, status = 'manual') {
  const timestamp = tag.created_at ?? '2026-12-05T08:38:00Z';
  return {
    id, iid: id, project_id: project.id, status,
    ref: tag.name, sha: tag.commit.id ?? tag.commit.short_id, source: 'push',
    web_url: `${project.web_url}/-/pipelines/${id}`,
    created_at: timestamp, updated_at: timestamp,
  };
}

const stages = [
  { name: 'build', detailedStatus: { group: 'success' } },
  { name: 'deploy', detailedStatus: { group: 'manual' } },
  { name: 'verify', detailedStatus: { group: 'scheduled' } },
];

export function tagPipelineGraphql(payload) {
  return payload.query?.includes('PipelineOverviewStages')
    ? { data: { project: { pipeline: { stages: { nodes: stages, pageInfo: { hasNextPage: false } } } } } }
    : { data: {} };
}

export function demoTagPipelineJobs(pipeline) {
  return stages.map(({ name, detailedStatus }, index) => ({
    id: pipeline.id * 10 + index,
    name: `${name}-nginx`,
    stage: name,
    status: detailedStatus.group,
    ref: pipeline.ref,
    created_at: pipeline.created_at,
    web_url: `${pipeline.web_url}/jobs/${index + 1}`,
    pipeline,
  }));
}
