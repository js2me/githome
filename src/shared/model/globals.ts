import type { ViewModelStore } from 'mobx-view-model';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import type { ReviewDiffSnapshot } from '@/shared/api/gitlab/queries/merge-requests/diff-key';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import type { ThemeManager } from '@/shared/lib/theme/theme-manager';

export interface Globals {
  readonly offline?: {
    hasFailedReads(account: ForgeConnection): boolean;
    latestDiff(scope: string): ReviewDiffSnapshot | null;
  };
  readonly stores: {
    readonly settings: SettingsStore;
    readonly theme: ThemeManager;
    readonly viewModels: ViewModelStore;
  };
}
