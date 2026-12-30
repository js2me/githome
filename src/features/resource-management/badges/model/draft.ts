import { actionBound, observable } from '@xmob/core';
import type {
  Badge,
  BadgeFields,
} from '@/shared/api/gitlab/endpoints/projects/badges/contracts';
import {
  address,
  validName,
} from '@/shared/api/gitlab/endpoints/projects/badges/urls';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';

export const presets = ['pipeline', 'coverage', 'release'] as const;
type Preset = (typeof presets)[number];
export function badgePreset(
  server: string,
  id: Preset,
): BadgeFields | undefined {
  const base = normalizeGitlabBaseUrl(server);
  const url = parseWebUrl(base);
  if (!url || url.username || url.password || url.search || url.hash) return;
  const root = `${base}/%{project_path}`;
  const branch = '%{default_branch}';
  return {
    name: t(`badges.${id}`),
    image:
      root +
      (id === 'release'
        ? '/-/badges/release.svg'
        : `/badges/${branch}/${id}.svg`),
    link: root + (id === 'release' ? '/-/releases' : `/-/commits/${branch}`),
  };
}
export class BadgeDraft {
  @observable accessor name: string;
  @observable accessor image: string;
  @observable accessor link: string;
  @observable accessor confirmed = false;
  constructor(readonly initial?: Badge) {
    this.name = initial?.name ?? '';
    this.link = initial?.fields?.link ?? '';
    this.image = initial?.fields?.image ?? '';
  }
  @actionBound change(key: keyof BadgeFields, value: string) {
    this[key] = value;
    this.confirmed = false;
  }
  @actionBound acknowledge(value: boolean) {
    this.confirmed = value;
  }
  @actionBound apply(preset: BadgeFields) {
    this.image = preset.image;
    this.link = preset.link;
    this.name = preset.name;
    this.confirmed = false;
  }
  get dirty() {
    const fields = this.initial?.fields;
    return (
      this.name !== (fields?.name ?? '') ||
      this.link !== (fields?.link ?? '') ||
      this.image !== (fields?.image ?? '')
    );
  }
  get http() {
    return [this.image, this.link].some(
      (value) => address(value)?.protocol === 'http:',
    );
  }
  get valid() {
    return !!(
      validName(this.name) &&
      address(this.image) &&
      address(this.link)
    );
  }
  get fields(): BadgeFields {
    return { name: this.name, link: this.link, image: this.image };
  }
}
