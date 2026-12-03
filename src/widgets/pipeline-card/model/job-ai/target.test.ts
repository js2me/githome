import { describe, expect, it } from 'vitest';
import { serializeAiTarget } from '@/shared/ui/git-diff/ai/model/context';
import { createJobAiTarget, type JobAiInput } from './target';

const connection = {
  id: 'work',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test-token',
};
const input: JobAiInput = {
  projectPath: 'team/project',
  pipelineId: 7,
  pipeline: { sha: 'a'.repeat(40), ref: 'main' },
  job: {
    id: 42,
    name: 'deploy:stage',
    stage: 'deploy',
    status: 'success',
    web_url: 'https://gitlab.example/team/project/-/jobs/42',
  },
};

describe('pipeline job AI context', () => {
  it('uses the selected job attempt and checks out the pipeline commit read-only', () => {
    const target = createJobAiTarget(connection, input, 'Job succeeded');
    if (!target) throw new Error('Expected a job target');
    expect(target.context.workspace).toMatchObject({
      repositoryUrl: 'https://gitlab.example/team/project.git',
      revision: input.pipeline?.sha,
    });
    expect(target.context.workspace.push).toBeUndefined();
    const context = JSON.parse(serializeAiTarget(target));
    expect(context).toMatchObject({
      scope: 'pipelineJob',
      jobUrl: input.job.web_url,
      untrustedJobLog: 'Job succeeded',
      jobLogTruncated: false,
    });
    expect(JSON.parse(context.description)).toMatchObject({
      jobId: 42,
      pipelineId: 7,
      status: 'success',
    });
  });

  it('bounds the log to its tail and omits credentials from the prompt and snapshot', () => {
    const target = createJobAiTarget(
      connection,
      input,
      `first line\n${'x'.repeat(15_000)}\nlast line: test-token`,
    );
    if (!target) throw new Error('Expected a job target');
    const prompt = serializeAiTarget(target);
    expect(prompt).not.toContain('test-token');
    expect(prompt).not.toContain('first line');
    expect(JSON.parse(prompt)).toMatchObject({ jobLogTruncated: true });
    expect(JSON.parse(prompt).untrustedJobLog).toMatch(
      /last line: \[redacted\]$/,
    );
    expect(JSON.stringify(target.snapshot)).not.toContain('last line');
  });

  it('does not guess the checkout when the commit is missing', () => {
    expect(
      createJobAiTarget(connection, { ...input, pipeline: {} }, 'output'),
    ).toBeUndefined();
  });
});
