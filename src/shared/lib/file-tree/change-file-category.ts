export const changeFileCategories = [
  'implementation',
  'tests',
  'configuration',
  'docs',
  'assets',
  'generated',
] as const;

export type ChangeFileCategory = (typeof changeFileCategories)[number];

export const getChangeFileCategory = (path: string): ChangeFileCategory => {
  const normalized = path.toLowerCase();
  const name = normalized.split('/').at(-1) ?? '';

  if (
    /^(?:pnpm-lock\.yaml|yarn\.lock|package-lock\.json|npm-shrinkwrap\.json|bun\.lockb?|composer\.lock|cargo\.lock|gemfile\.lock|poetry\.lock|uv\.lock|go\.sum)$/.test(
      name,
    ) ||
    /(?:^|\/)(?:dist|generated|__generated__|coverage|node_modules)\//.test(
      normalized,
    ) ||
    /\.(?:generated|gen|min)\.[^.]+$/.test(name)
  ) {
    return 'generated';
  }

  if (
    /(?:^|\/)(?:\.github\/workflows|\.circleci|\.vscode|\.idea)\//.test(
      normalized,
    ) ||
    /^(?:package\.json|tsconfig(?:\..+)?\.json|jsconfig\.json|biome\.jsonc?|\.gitlab-ci\.ya?ml|dockerfile(?:\..+)?|makefile|compose\.ya?ml|docker-compose\.ya?ml|\.env(?:\..+)?|\.[a-z]+rc(?:\..+)?|\.(?:gitignore|gitattributes|editorconfig))$/.test(
      name,
    ) ||
    /(?:^|\.)config\.[^.]+$/.test(name)
  ) {
    return 'configuration';
  }

  if (
    /(?:^|\/)(?:tests?|__tests__|specs?|__snapshots__)\//.test(normalized) ||
    /(?:\.(?:test|spec)|_test|^test_[^.]+)\.[^.]+$/.test(name) ||
    /\.snap$/.test(name)
  ) {
    return 'tests';
  }

  if (
    /(?:^|\/)docs?\//.test(normalized) ||
    /\.(?:md|mdx|rst|adoc)$/.test(name) ||
    /^(?:readme|license|changelog|contributing)(?:\.|$)/.test(name)
  ) {
    return 'docs';
  }

  if (
    /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|woff2?|ttf|otf|mp[34]|ogg|wav|webm|pdf)$/.test(
      name,
    )
  ) {
    return 'assets';
  }

  return 'implementation';
};
