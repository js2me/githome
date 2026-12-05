export type EnvironmentScope = 'active' | 'stopped';

export interface EnvironmentActor {
  id: number;
  name: string;
  username: string;
  avatar_url?: string | null;
  web_url?: string;
  path?: string;
}

export interface EnvironmentJob {
  id?: number;
  name: string;
  status?: string;
  play_path?: string;
  web_path?: string;
  web_url?: string;
  build_path?: string;
  retry_path?: string;
  tag?: boolean;
  finished_at?: string | null;
  commit?: EnvironmentCommit;
  pipeline?: { id: number; project_id?: number; web_url?: string };
}

interface EnvironmentCommit {
  id?: string;
  title?: string;
  short_id?: string;
  commit_path?: string;
  author_name?: string;
  author?: EnvironmentActor;
}

export interface EnvironmentDeployment {
  id: number;
  iid?: number;
  environment?: { id: number };
  finished_at?: string | null;
  status: string;
  web_path?: string;
  sha?: string;
  ref?: string | { name: string; ref_path?: string };
  tag?: boolean;
  created_at?: string;
  updated_at?: string;
  deployed_at?: string;
  is_last?: boolean;
  tier_in_yaml?: string;
  user?: EnvironmentActor | null;
  commit?: EnvironmentCommit;
  deployable?: EnvironmentJob | null;
  manual_actions?: EnvironmentJob[];
  scheduled_actions?: EnvironmentJob[];
}

export interface ProjectEnvironment {
  id: number;
  name: string;
  state: 'available' | 'stopping' | 'stopped';
  external_url?: string | null;
  tier?: string;
  environment_type?: string | null;
  name_without_type?: string;
  description?: string;
  can_stop?: boolean;
  can_force_stop?: boolean;
  can_delete?: boolean;
  terminal_path?: string;
  auto_stop_at?: string;
  cancel_auto_stop_path?: string;
  last_deployment?: EnvironmentDeployment | null;
  upcoming_deployment?: EnvironmentDeployment | null;
}

export type EnvironmentListItem =
  | { kind: 'folder'; name: string; size: number }
  | { kind: 'environment'; value: ProjectEnvironment };

export interface EnvironmentListPage {
  items: EnvironmentListItem[];
  active: number;
  stopped: number;
  hasNextPage: boolean;
  pollInterval?: number;
  canClean?: boolean;
  canEnableReview?: boolean;
}

export interface EnvironmentListParams {
  projectId: number;
  projectPath: string;
  scope: EnvironmentScope;
  search: string;
  page: number;
  folder: string;
  canManage: boolean;
}
