import { normalizeGitlabBaseUrl } from '../links/gitlab-url';

export function resolveMarkdownUpload(
  source: string,
  gitlabUrl: string,
  project: { projectId: number; projectPath: string },
) {
  const base = new URL(normalizeGitlabBaseUrl(gitlabUrl));
  if (!URL.canParse(source, base)) return;
  const url = new URL(source, base);
  if (url.origin !== base.origin || url.username || url.password) return;

  const prefix = base.pathname.replace(/\/+$/, '');
  const pathname = url.pathname.startsWith(`${prefix}/`)
    ? url.pathname.slice(prefix.length)
    : url.pathname;
  const match = pathname.match(/^(.*?)\/uploads\/([a-f0-9]{32})\/([^/]+)$/i);
  if (!match) return;
  const [, owner, secret, filename] = match;

  try {
    const decodedOwner = decodeURIComponent(owner);
    const numeric = decodedOwner.match(/^\/-\/project\/([1-9]\d*)$/);
    const current = `/${project.projectPath}`;
    if (
      owner &&
      !numeric &&
      decodedOwner !== current &&
      decodedOwner !== `${current}/-`
    )
      return;
    const name = decodeURIComponent(filename);
    if (!name || name === '.' || name === '..' || /[/\\\0]/.test(name)) return;

    const id = numeric?.[1] ?? project.projectId;
    const upload = `/uploads/${secret}/${encodeURIComponent(name)}`;
    const instance = base.origin + prefix;
    return {
      api: `${instance}/api/v4/projects/${id}${upload}`,
      web: owner ? url.href : `${instance}/-/project/${id}${upload}`,
    };
  } catch {
    return;
  }
}
