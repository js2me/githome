import { createBrowserHistory, createQueryParams } from 'mobx-location-history';
import {
  createRoute,
  createVirtualRoute,
  Router as RouterLib,
  routeConfig,
} from 'mobx-route';

export interface RouterParams {
  history?: Parameters<typeof createBrowserHistory>[0];
}

const defineRoutes = () => {
  const repository = createRoute('/repository/:projectId', { exact: false });
  const files = repository.extend('/files', { exact: true });
  const mergeRequests = repository.extend('/merge-requests', { exact: true });
  const mergeRequest = mergeRequests.extend('/:mergeRequestIid', {
    exact: true,
  });
  const issues = repository.extend('/issues', { exact: true });
  const issue = issues.extend('/:issueIid', { exact: true });
  const pipelines = repository.extend('/pipelines', { exact: true });
  const analytics = repository.extend('/analytics', { exact: true });

  const forgeRepository = createRoute('/forge/:connectionId/:owner/:repo', {
    exact: true,
  });
  const forgePullRequest = forgeRepository.extend('/pull-requests/:number', {
    exact: true,
  });

  return {
    forgeRepository,
    forgePullRequest,
    home: createRoute('/', { exact: true }),
    group: createRoute('/group/:groupPath', { exact: true }),
    repository,
    files,
    mergeRequests,
    mergeRequest,
    issues,
    issue,
    pipelines,
    analytics,
    notFound: createVirtualRoute(),
  };
};

type RoutesMap = ReturnType<typeof defineRoutes>;

export class Router extends RouterLib<RoutesMap> {
  history;
  query;
  // просто чтобы ссылался сюда
  declare routes;

  constructor(params?: RouterParams) {
    const history = createBrowserHistory(params?.history);
    const query = createQueryParams({ history });

    routeConfig.set({
      history,
      queryParams: query,
    });

    super({
      routes: defineRoutes(),
      history,
      queryParams: query,
    });

    this.history = history;
    this.query = query;
  }
}
