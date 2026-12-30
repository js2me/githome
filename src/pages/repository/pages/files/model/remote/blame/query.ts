import {
  fetchGitlabJson,
  GitLabGraphqlError,
  gitlabGraphql,
} from '@/shared/api/gitlab/client';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { validGitPath } from '../folders/path';
import type { RemoteRepository } from '../repository';
import type { BlameSource, BlameTarget, LineRange } from './source';

// GitLab also exposes highlighted HTML in groups.lines. Read the text from
// the pinned file instead, and request only the authors and boundaries.
const query = `query FileBlame($project:ID!,$ref:String!,$path:String!,$from:Int!,$to:Int!,$ignore:Boolean!,$detect:Boolean!){
  project(fullPath:$project){repository{
    ignored:blobs(paths:[".git-blame-ignore-revs"]) @include(if:$detect){nodes{path}}
    blobs(paths:[$path],ref:$ref){nodes{path blame(fromLine:$from,toLine:$to,ignoreRevs:$ignore){
      groups{lineno span previousPath commit{sha title parentSha authorName committedDate}}
    }}}
  }}
}`;
interface Group {
  lineno: number;
  span: number;
  previousPath?: string | null;
  commit: {
    sha: string;
    title?: string | null;
    authorName?: string | null;
    committedDate?: string | null;
    parentSha?: string | null;
  };
}
interface Response {
  project?: {
    repository?: {
      ignored?: { nodes?: { path: string }[] };
      blobs?: { nodes?: { path: string; blame?: { groups?: Group[] } }[] };
    };
  };
}
interface RestGroup {
  lines: string[];
  commit: {
    id: string;
    message?: string;
    title?: string;
    author_name?: string;
    committed_date?: string;
  };
}
interface Options extends LineRange {
  project: string;
  ignore: boolean;
  canIgnore?: boolean;
  rest?: boolean;
}
export interface Attribution {
  sha: string;
  title: string;
  date?: string;
  author: string;
  first: number;
  lines: string[];
  previous?: BlameTarget;
}
function malformed() {
  return new LocalizedError('blame.unavailable');
}
function normalize(
  source: BlameSource,
  range: LineRange,
  groups?: Group[],
): Attribution[] {
  if (!Array.isArray(groups)) throw malformed();
  let next = range.start;
  const result = groups.map(({ lineno, span, previousPath, commit }) => {
    if (
      !commit?.sha ||
      !isFullCommitSha(commit.sha) ||
      lineno !== next ||
      !Number.isSafeInteger(span) ||
      span < 1 ||
      lineno + span - 1 > range.end
    )
      throw malformed();
    next += span;
    const parent = commit.parentSha;
    return {
      sha: commit.sha,
      title: commit.title ?? '',
      author: commit.authorName ?? '',
      date:
        commit.committedDate &&
        Number.isFinite(Date.parse(commit.committedDate))
          ? commit.committedDate
          : undefined,
      first: lineno,
      lines: source.lines.slice(lineno - 1, next - 1),
      previous:
        parent &&
        isFullCommitSha(parent) &&
        parent !== commit.sha &&
        previousPath &&
        validGitPath(previousPath)
          ? { sha: parent, path: previousPath }
          : undefined,
    };
  });
  if (next !== range.end + 1) throw malformed();
  return result;
}
async function restGroups(
  api: RemoteRepository,
  source: BlameSource,
  range: LineRange,
) {
  const rows = await fetchGitlabJson<RestGroup[]>(
    api.connection,
    `${api.filePath(source.path)}/blame`,
    {
      query: {
        ref: source.sha,
        'range[start]': range.start,
        'range[end]': range.end,
      },
      cache: 'no-store',
      signal: api.signal,
    },
  );
  let next = range.start;
  if (!Array.isArray(rows)) throw malformed();
  const groups = rows.map(({ lines, commit }) => {
    if (!Array.isArray(lines) || !commit?.id) throw malformed();
    const lineno = next;
    next += lines.length;
    return {
      lineno,
      span: lines.length,
      commit: {
        sha: commit.id,
        title: commit.title ?? commit.message?.split(/\r?\n/, 1)[0],
        authorName: commit.author_name,
        committedDate: commit.committed_date,
      },
    };
  });
  return {
    groups: normalize(source, range, groups),
    canIgnore: false,
    rest: true,
  };
}
function unsupported(error: unknown) {
  if (error instanceof GitLabGraphqlError)
    return error.errors.some(
      ({ extensions }) =>
        extensions?.code === 'undefinedField' ||
        extensions?.code === 'argumentNotAccepted',
    );
  return (
    error instanceof Error &&
    'status' in error &&
    (error.status === 404 || error.status === 405)
  );
}
export async function attributions(
  api: RemoteRepository,
  source: BlameSource,
  options: Options,
) {
  const { project, start, end, ignore, canIgnore, rest } = options;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 1 ||
    end < start ||
    end - start >= 100 ||
    end > source.lines.length ||
    (ignore && !canIgnore)
  )
    throw malformed();
  if (rest || !project) {
    if (ignore) throw malformed();
    return restGroups(api, source, options);
  }
  try {
    const data = await gitlabGraphql<Response>(
      api.connection,
      query,
      {
        project,
        ref: source.sha,
        path: source.path,
        from: start,
        to: end,
        ignore,
        detect: canIgnore === undefined,
      },
      api.signal,
    );
    const repository = data.project?.repository;
    const file = repository?.blobs?.nodes?.find(
      (item) => item.path === source.path,
    );
    return {
      groups: normalize(source, options, file?.blame?.groups),
      canIgnore:
        canIgnore ??
        !!repository?.ignored?.nodes?.some(
          (item) => item.path === '.git-blame-ignore-revs',
        ),
      rest: false,
    };
  } catch (error) {
    api.signal.throwIfAborted();
    if (ignore || !unsupported(error)) throw error;
    return restGroups(api, source, options);
  }
}
