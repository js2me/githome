import { repositoryFiles } from '@/shared/lib/code-navigation/adapters/repository';
import { createNavigationEngine } from '@/shared/lib/code-navigation/create-engine';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { ACCOUNT_QUERY } from '@/shared/lib/navigation/account-location';
import type { NavigationSource } from '@/shared/ui/code-navigation/model/vm';

export function revisionSource(
  connection: GitLabConnection,
  project: number,
  sha: string,
  reviewPaths: readonly string[],
  fromMr?: number,
  version?: number,
): NavigationSource {
  return {
    engine: createNavigationEngine(
      repositoryFiles(connection, project, sha),
      reviewPaths,
    ),
    href: (target) => {
      const query = new URLSearchParams({
        [ACCOUNT_QUERY]: connection.id,
        commit: sha,
        file: target.path,
        lines: `L${target.range.start.line}`,
      });
      if (fromMr) {
        query.set('fromMr', String(fromMr));
        if (version) query.set('fromMrVersion', String(version));
      }
      return `/repository/${project}/files?${query}`;
    },
  };
}
