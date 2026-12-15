// Only identifiers cross back from an OS notification. Never navigate to an arbitrary URL.
export interface NotificationTarget {
  connectionId: string;
  revision: string;
  projectId: number;
  iid?: number;
  pipelineId?: number;
  jobId?: number;
}

export function isNotificationTarget(
  input: unknown,
): input is NotificationTarget {
  if (!input || typeof input !== 'object') return false;
  const fields = [
    'connectionId',
    'revision',
    'projectId',
    'iid',
    'pipelineId',
    'jobId',
  ];
  if (Object.keys(input).some((key) => !fields.includes(key))) return false;
  const target = input as Partial<NotificationTarget>;
  const isId = (value?: number) =>
    Number.isSafeInteger(value) && Number(value) > 0;
  return (
    typeof target.connectionId === 'string' &&
    target.connectionId.length > 0 &&
    typeof target.revision === 'string' &&
    isId(target.projectId) &&
    (target.iid !== undefined
      ? isId(target.iid) &&
        target.pipelineId === undefined &&
        target.jobId === undefined
      : isId(target.pipelineId) &&
        (target.jobId === undefined || isId(target.jobId)))
  );
}

export interface NotificationMessage {
  title: string;
  body: string;
  target?: NotificationTarget;
}

export interface NotificationState {
  permission: 'available' | 'granted' | 'prompt' | 'denied' | 'unsupported';
  fast?: boolean;
  fastBlocked?: boolean;
  readError?: boolean;
}

export interface DesktopNotifications {
  getState(): Promise<NotificationState>;
  show(message: NotificationMessage): Promise<void>;
  clear(): Promise<void>;
  subscribe(listener: () => void): () => void;
  takePending(): Promise<NotificationTarget[]>;
}
