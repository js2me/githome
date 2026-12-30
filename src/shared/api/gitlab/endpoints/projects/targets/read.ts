import { GitLabGraphqlError, gitlabGraphql } from '../../../client';
import {
  changed,
  readRule,
  type TargetProject,
  type TargetRule,
  type TargetRules,
  unavailable,
} from './rules';

interface Page {
  currentUser?: { id?: string };
  project?: {
    id?: string;
    fullPath?: string;
    archived?: boolean;
    markedForDeletion?: boolean;
    userPermissions?: { adminProject?: boolean };
    licensedFeatureAvailability?: { available?: boolean };
    targetBranchRules?: {
      count: number;
      nodes: (TargetRule | null)[];
      pageInfo: { hasNextPage: boolean; endCursor?: string };
    } | null;
  } | null;
}

const query = `query ProjectTargetBranchRules($path: ID!, $after: String) {
  currentUser { id }
  project(fullPath: $path) {
    id fullPath archived markedForDeletion userPermissions { adminProject }
    licensedFeatureAvailability(feature: TARGET_BRANCH_RULES) { available }
    targetBranchRules(first: 100, after: $after) {
      count nodes { id name targetBranch }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;

// Never use a partial list: an omitted earlier rule can change which branch wins.
export async function readTargetRules(
  scope: TargetProject,
  signal: AbortSignal,
): Promise<TargetRules> {
  const { projectPath, projectId, connection } = scope;
  const rules: TargetRule[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  const cursors = new Set<string>();
  let after: string | undefined;
  let first: { actor: string; editable: boolean; count: number } | undefined;
  do {
    signal.throwIfAborted();
    const data: Page = await gitlabGraphql<Page>(
      connection,
      query,
      { path: projectPath, after },
      signal,
    ).catch((error) => {
      if (
        error instanceof GitLabGraphqlError &&
        error.errors.some((item) => item.extensions?.code === 'undefinedField')
      )
        throw unavailable();
      throw error;
    });
    signal.throwIfAborted();
    const project = data?.project;
    const actor = data?.currentUser?.id;
    const page = project?.targetBranchRules;
    if (
      !actor ||
      !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) ||
      !project ||
      !page ||
      project.licensedFeatureAvailability?.available !== true
    )
      throw unavailable();
    if (
      project.id !== `gid://gitlab/Project/${projectId}` ||
      project.fullPath !== projectPath ||
      !Number.isSafeInteger(page.count) ||
      page.count < 0 ||
      !Array.isArray(page.nodes) ||
      typeof page.pageInfo?.hasNextPage !== 'boolean'
    )
      throw changed();
    const editable =
      project.userPermissions?.adminProject === true &&
      project.archived === false &&
      project.markedForDeletion === false;
    first ??= { actor, editable, count: page.count };
    if (
      first.actor !== actor ||
      first.editable !== editable ||
      first.count !== page.count
    )
      throw changed();
    for (const node of page.nodes) {
      const rule = readRule(node);
      if (ids.has(rule.id) || names.has(rule.name)) throw changed();
      ids.add(rule.id);
      names.add(rule.name);
      rules.push(rule);
    }
    if (!page.pageInfo.hasNextPage) {
      if (rules.length !== page.count) throw changed();
      return { projectId, projectPath, actor, editable, rules };
    }
    after = page.pageInfo.endCursor;
    if (
      !page.nodes.length ||
      rules.length >= page.count ||
      !after ||
      cursors.has(after)
    )
      throw changed();
    cursors.add(after);
  } while (after);
  throw changed();
}
