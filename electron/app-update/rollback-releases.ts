import { compareStableVersions } from "../../src/shared/lib/app-update/stable-version";

export const githubFeed = { provider: "github", owner: "js2me", repo: "githome" } as const;
const repository = `${githubFeed.owner}/${githubFeed.repo}`;

interface Release {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string }[];
}

export async function listRollbackReleases(version: string, manifest: string) {
  const tags = new Map<string, string>();
  for (let page = 1; ; page++) {
    const response = await fetch(
      `https://api.github.com/repos/${repository}/releases?per_page=100&page=${page}`,
      {
        headers: { Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) throw new Error(`GitHub Releases: HTTP ${response.status}`);

    for (const release of await response.json() as Release[]) {
      const tag = release.tag_name;
      if (
        !release.draft && !release.prerelease &&
        compareStableVersions(tag, version) === -1 &&
        release.assets.some(({ name }) => name === manifest)
      ) {
        tags.set(tag.replace(/^v/, ""), tag);
      }
    }

    if (!response.headers.get("link")?.includes('rel="next"')) break;
  }

  return [...tags]
    .sort(([left], [right]) => compareStableVersions(right, left) ?? 0)
    .slice(0, 10)
    .map(([version, tag]) => ({
      version,
      feedUrl: `https://github.com/${repository}/releases/download/${tag}/`,
    }));
}
