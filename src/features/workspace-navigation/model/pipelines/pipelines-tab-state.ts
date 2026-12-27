import { observable, observableRef } from '@xmob/core';
import type { GitLabPipelineDC } from '@/shared/api/gitlab';

export const createPipelinesTabState = () =>
  observable(
    {
      statusFilter: '',
      sourceFilter: '',
      onlyMine: false,
      latestByTag: false,
      refSearch: '',
      refFilter: '',
      openedRun: null as GitLabPipelineDC | null,
      isCreateFormOpen: false,
      pipelineRef: '',
      variablesText: '',
    },
    { openedRun: observableRef },
  );

export type PipelinesTabState = ReturnType<typeof createPipelinesTabState>;
