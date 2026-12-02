import { localGitlabPath } from '../merge-requests/environments/environment-links';

export const environmentsWebPath = (projectPath: string) =>
  `/${projectPath.split('/').map(encodeURIComponent).join('/')}/-/environments`;

export function environmentJobId(
  gitlabUrl: string,
  projectPath: string,
  action: 'play' | 'retry',
  path?: string,
) {
  const local = localGitlabPath(gitlabUrl, path);
  const match = local?.match(
    /^\/(.+)\/-\/(?:jobs|builds)\/([1-9]\d*)\/(play|retry)(?:\.json)?$/,
  );
  if (!match || match[3] !== action) return;
  try {
    const id = Number(match[2]);
    if (
      decodeURIComponent(match[1]) === projectPath &&
      Number.isSafeInteger(id)
    )
      return id;
  } catch {
    return;
  }
}
