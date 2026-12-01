export interface EnvironmentTarget {
  project: number | string;
  id: number;
}

export interface PipelineEnvironment {
  id: number;
  name: string;
  href?: string;
  appUrl?: string;
  status?: string | null;
  deployedAt?: string | null;
  deploy?: EnvironmentTarget;
  stop?: EnvironmentTarget;
}

export interface EnvironmentPipeline {
  projectId: number;
  projectPath: string;
  pipelineId: number;
  sha?: string;
  ref?: string;
  createdAt?: string;
}

export interface NativeEnvironment {
  id: number;
  name: string;
  url?: string;
  external_url?: string | null;
  status?: string | null;
  deployed_at?: string | null;
  environment_available?: boolean;
  stop_url?: string;
  details?: {
    playable_build?: { play_path?: string } | null;
    playable_job?: { play_path?: string } | null;
  } | null;
}
