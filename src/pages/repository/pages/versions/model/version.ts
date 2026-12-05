export type VersionSection = 'tags' | 'releases';

export interface RepositoryTag {
  name: string;
  message: string | null;
  protected: boolean;
  created_at?: string | null;
  commit: { short_id: string };
}

export interface RepositoryRelease {
  tag_name: string;
  name: string | null;
  description: string | null;
  released_at: string;
}
