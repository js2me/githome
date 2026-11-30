import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../client';
import type { GitLabPipelineUserDC } from '../../data-contracts';

type PipelineUsers = Record<number, GitLabPipelineUserDC | undefined>;
type PipelineUserAliases = Record<
  string,
  { user: GitLabPipelineUserDC | null } | null
>;

const batchSize = 20;

export const getPipelineUsers = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineIds: readonly number[],
  signal?: AbortSignal,
): Promise<PipelineUsers> => {
  const batches = [];
  for (let start = 0; start < pipelineIds.length; start += batchSize) {
    batches.push(pipelineIds.slice(start, start + batchSize));
  }

  const entries = await Promise.all(
    batches.map(async (ids) => {
      const variables: Record<string, string> = { path: projectPath };
      const declarations = ['$path: ID!'];
      const fields = ids.map((id, index) => {
        const key = `run${index}`;
        declarations.push(`$${key}: CiPipelineID!`);
        variables[key] = `gid://gitlab/Ci::Pipeline/${id}`;
        return `${key}: pipeline(id: $${key}) { user { name username avatar_url: avatarUrl } }`;
      });
      const result = await gitlabGraphql<{
        project: PipelineUserAliases | null;
      }>(
        connection,
        `query PipelineUsers(${declarations.join(', ')}) {
          project(fullPath: $path) { ${fields.join('\n')} }
        }`,
        variables,
        signal,
      );
      return ids.flatMap((id, index) => {
        const user = result.project?.[`run${index}`]?.user;
        return user ? [[id, user] as const] : [];
      });
    }),
  );
  return Object.fromEntries(entries.flat());
};
