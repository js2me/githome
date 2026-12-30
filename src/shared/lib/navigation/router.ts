import { createBrowserHistory, createQueryParams } from 'mobx-location-history';
import {
  createRoute,
  createVirtualRoute,
  Router as RouterLib,
  routeConfig,
} from 'mobx-route';
import {
  ACCOUNT_QUERY,
  accountQuery,
  LOCAL_REPOSITORIES_PATH,
} from './account-location';
import { USER_ANALYTICS_PATH, USER_PROFILE_PATH } from './user-profile';

export interface RouterParams {
  gitlabConnectionId?: () => string | null;
  history?: Parameters<typeof createBrowserHistory>[0];
}

const defineRoutes = () => {
  const repository = createRoute('/repository/:projectId', { exact: false });
  const files = repository.extend('/files', { exact: true });
  const versions = repository.extend('/tags-and-releases', { exact: true });
  const mergeRequests = repository.extend('/merge-requests', { exact: true });
  const mergeRequest = mergeRequests.extend('/:mergeRequestIid', {
    exact: true,
  });
  const issues = repository.extend('/issues', { exact: true });
  const issue = issues.extend('/:issueIid', { exact: true });
  const team = repository.extend('/team', { exact: true });
  const pipelines = repository.extend('/pipelines', { exact: true });
  const environments = repository.extend('/environments', { exact: true });
  const environment = environments.extend('/:environmentId', {
    exact: true,
  });
  const projectResource = repository.extend('/details/:resource/:value', {
    exact: true,
  });
  const projectSettings = repository.extend('/settings', { exact: true });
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
    localRepositories: createRoute(LOCAL_REPOSITORIES_PATH, { exact: true }),
    user: createRoute(USER_PROFILE_PATH, { exact: true }),
    userAnalytics: createRoute(USER_ANALYTICS_PATH, { exact: true }),
    group: createRoute('/group/:groupPath', { exact: true }),
    repository,
    files,
    versions,
    mergeRequests,
    mergeRequest,
    issues,
    issue,
    team,
    pipelines,
    environments,
    environment,
    projectResource,
    analytics,
    projectSettings,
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
      // Keep normal GitLab links (including copied URLs) on the current account.
      createUrl: (url) => {
        const route = url.params;
        if (
          !route ||
          !(
            'projectId' in route ||
            'groupPath' in route ||
            'userRef' in route
          ) ||
          url.query?.[ACCOUNT_QUERY] !== undefined
        )
          return url;
        const id = params?.gitlabConnectionId?.();
        return id
          ? { ...url, query: { ...url.query, ...accountQuery(id) } }
          : url;
      },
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
