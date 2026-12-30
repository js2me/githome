import { type BadgeFields, invalid, type Preview } from './contracts';

export const placeholders = [
  'project_path',
  'project_title',
  'project_name',
  'project_id',
  'project_namespace',
  'group_name',
  'gitlab_server',
  'gitlab_pages_domain',
  'default_branch',
  'commit_sha',
  'latest_tag',
];
const sensitive =
  /(?:^|[_-])(?:auth|authorization|password|passwd|secret|token|signature|credential|api[_-]?key|access[_-]?token|private[_-]?token|jwt)(?:$|[_-])/i;
function privateData(url: URL) {
  for (const params of [
    url.searchParams,
    new URLSearchParams(url.hash.slice(1)),
  ]) {
    for (const [key, value] of params)
      if (
        /(?:^|[_-])key$/i.test(key) ||
        sensitive.test(key) ||
        /^(?:bearer |glpat-|gldt-|glrt-|gloas-)/i.test(value)
      )
        return true;
  }
  return false;
}
export function address(value: unknown, template = true): URL | undefined {
  if (
    typeof value !== 'string' ||
    !/^https?:\/\/[^/\s]/i.test(value) ||
    /[\s\\\0]/.test(value)
  )
    return;
  const authority = value.split(/[/?#]/)[2];
  if (!authority || /[@%{}]/.test(authority)) return;
  const example = value.replace(/%\{([a-z_]+)\}/g, (part, id) =>
    template && placeholders.includes(id) ? 'sample' : part,
  );
  if (/[{}]/.test(example)) return;
  const url = URL.parse(example);
  if (!url?.hostname || url.username || url.password || privateData(url))
    return;
  return url;
}
export function validName(name: unknown): name is string {
  return (
    typeof name === 'string' && name === name.trim() && !/[\n\r\0]/.test(name)
  );
}
export function fields(input: BadgeFields): BadgeFields {
  if (
    !input ||
    !validName(input.name) ||
    !address(input.link) ||
    !address(input.image)
  )
    throw invalid();
  const { name, link, image } = input;
  return { name, link, image };
}
function resolve(original: string, rendered: unknown) {
  const before = address(original);
  const after = address(rendered, false);
  if (
    before &&
    after &&
    before.origin === after.origin &&
    (original.includes('%{') || before.href === after.href)
  )
    return after.href;
}
// A group without projects cannot resolve placeholders. Do not issue an
// image request to the unexpanded template or to a substituted host.
export function preview(
  input: BadgeFields,
  row: Record<string, unknown>,
): Preview | undefined {
  if (row.link_url !== input.link || row.image_url !== input.image)
    throw invalid();
  const link = resolve(input.link, row.rendered_link_url);
  const image = resolve(input.image, row.rendered_image_url);
  if (link && image) return { link, image };
  if (
    row.link_url === row.rendered_link_url &&
    row.image_url === row.rendered_image_url
  )
    return;
  throw invalid();
}
