const projectPath = '/group/alpha/-';
const devApp = 'https://dev.example.test/';
const previewApp = 'https://preview.example.test/';

export function createEnvironmentFixture() {
  let mode = false;
  const actions = new Set();
  let stopped = false;
  let deployed = false;
  return {
    setMode(next) {
      mode = next;
      actions.clear();
      stopped = false;
      deployed = false;
    },
    actions,
    reply(path, method, query, variables, search) {
      if (path === `${projectPath}/merge_requests/156/ci_environments_status`) {
        if (mode === 'fallback') return { status: 302 };
        return { data: mode === 'native' ? [
          {
            id: 71, name: 'dev', url: `${projectPath}/environments/71`,
            status: deployed ? 'running' : 'created',
            external_url: devApp, environment_available: true,
            details: deployed ? null : { playable_build: { play_path: `${projectPath}/jobs/9123/play` } },
          },
          {
            id: 72, name: 'feature/mr-156', url: `${projectPath}/environments/72`, status: 'success',
            deployed_at: '2026-07-27T10:00:00Z', environment_available: !stopped, external_url: previewApp,
            stop_url: `${projectPath}/environments/72/stop`,
          },
          {
            id: 73, name: 'stage', url: '/group/platform/beta/-/environments/73?tab=deployment-history', status: 'created',
            details: { playable_build: { play_path: `${projectPath}/jobs/9124/play` } },
          },
        ] : [] };
      }
      if (mode === 'native' && method === 'POST') {
        if (path === '/api/v4/projects/group%2Falpha/jobs/9123/play') {
          deployed = true;
          actions.add('deploy');
          return { data: { id: 9123, status: 'running' } };
        }
        if (path === '/api/v4/projects/group%2Falpha/environments/72/stop') {
          stopped = true;
          actions.add('stop');
          return { data: { id: 72, state: 'stopped' } };
        }
      }
      if (path === '/api/v4/projects/2/environments/73') {
        return { data: { id: 73, name: 'stage', state: 'available' } };
      }
      if (path === '/api/v4/projects/2/deployments' && search.get('environment') === 'stage') {
        return { data: [] };
      }
      if (path === '/api/v4/projects/1/environments/72') {
        return { data: { id: 72, name: 'feature/mr-156', external_url: previewApp, state: stopped ? 'stopped' : 'available' } };
      }
      if (path === '/api/v4/projects/1/deployments' && search.get('environment') === 'feature/mr-156') {
        const page = search.get('page');
        return {
          headers: { 'X-Next-Page': page === '1' ? '2' : '' },
          data: page === '1' ? [
            { id: 202, environment: { id: 72 }, status: 'success', ref: 'feature/mr-156', sha: 'e1a5e9c0a1',
              deployable: { pipeline: { id: 4821, project_id: 1 }, finished_at: '2026-07-27T10:00:00Z' } },
            { id: 203, environment: { id: 72 }, status: 'success', ref: 'release', sha: 'ba5eba11',
              commit: { title: 'Cross-project deployment', commit_path: '/group/platform/beta/-/commit/ba5eba11' } },
            { id: 201, environment: { id: 999 }, status: 'success', ref: 'unrelated' },
          ] : [{ id: 200, environment: { id: 72 }, status: 'failed', ref: 'feature/mr-156' }],
        };
      }
      if (path === '/api/v4/projects/1/deployments') {
        return { data: mode === 'fallback' ? [
          {
            id: 101, sha: 'head-sha', ref: 'refs/merge-requests/156/head', status: 'success',
            environment: { id: 75, name: 'fallback preview', external_url: previewApp },
            deployable: { id: 9234, status: 'success', pipeline: { id: 4821 }, finished_at: '2026-07-27T10:00:00Z' },
          },
          {
            id: 102, sha: 'head-sha', ref: 'refs/merge-requests/156/head', status: 'created',
            environment: { id: 76, name: 'fallback dev' },
            deployable: { id: 9235, name: 'deploy-fallback', status: 'manual', pipeline: { id: 4821 } },
          },
          {
            id: 103, sha: 'old-sha', ref: 'unrelated', status: 'success',
            environment: { id: 77, name: 'unrelated deployment' },
            deployable: { id: 9236, status: 'success', pipeline: { id: 4800 } },
          },
          {
            id: 104, sha: 'head-sha', ref: 'refs/merge-requests/156/head', status: 'created',
            environment: { id: 78, name: 'fallback protected' },
            deployable: { id: 9237, name: 'deploy-protected', status: 'manual', pipeline: { id: 4821 } },
          },
        ] : [] };
      }
      if (query?.includes('PipelineEnvironmentPermissions')) {
        if (query.match(/\buserPermissions\b/g)?.length !== 1) {
          return { data: { errors: [{ message: '"userPermissions" field can be requested only for 1 Environment(s) at a time.' }] } };
        }
        const canDeploy = variables?.name === 'fallback dev' &&
          variables?.job === 'deploy-fallback' && variables?.pipeline === 'gid://gitlab/Ci::Pipeline/4821';
        return { data: { data: { project: {
          environment: { state: 'available', userPermissions: { stopEnvironment: canDeploy } },
          pipeline: variables?.job && {
            job: { id: 'gid://gitlab/Ci::Build/' + (canDeploy ? '9235' : '9237'), canPlayJob: canDeploy },
          },
        } } } };
      }
      if (query?.includes('PipelineOverviewStages') && variables?.id === 'gid://gitlab/Ci::Pipeline/4821') {
        return { data: { data: { project: { pipeline: { stages: {
          nodes: ['build', 'test', 'deploy'].map(name => ({ name, detailedStatus: { group: 'success' } })),
          pageInfo: { hasNextPage: false, endCursor: null },
        } } } } } };
      }
    },
  };
}

export async function checkPipelineEnvironments({ page, base, check, fixture, screenshotDir }) {
  const viewport = page.viewport();
  const card = 'section[aria-label="Пайплайн MR"].mr-pipeline-card';
  const rows = `${card} .mr-pipeline-environment`;
  const open = () => page.goto(base + '/repository/1/merge-requests/156', { waitUntil: 'domcontentloaded' });
  try {
    fixture.setMode('native');
    await page.setViewport({ width: 1520, height: 920, deviceScaleFactor: 1.5 });
    await open();
    await page.waitForSelector(`${rows}:nth-child(3)`, { visible: true, timeout: 5000 });
    await page.waitForSelector(`${card} .mr-pipeline-mini-stage:nth-child(3)`, { timeout: 5000 });
    check('MR pipeline has its own status card, commit, stages and three environments',
      await page.$eval(card, (el, dev, preview) => el.dataset.tone === 'success' &&
        el.querySelector('a[href*="commit=head-sha"]')?.textContent === 'head-sha' &&
        Boolean(el.querySelector('a[href="' + dev + '"]')) &&
        Boolean(el.querySelector('a[href="' + preview + '"]')), devApp, previewApp) &&
      !await page.$('section[aria-label="Пайплайн ветки"] .mr-pipeline-environment'));
    if (screenshotDir) {
      const element = await page.waitForSelector(card);
      await element.screenshot({ path: `${screenshotDir}/githome-mr-pipeline.png` });
    }

    const deploy = `${card} button[aria-label="Развернуть в dev"]`;
    const stop = `${card} button[aria-label="Остановить feature/mr-156"]`;
    await page.click(deploy);
    await page.waitForSelector(deploy, { hidden: true, timeout: 5000 });
    await page.click(stop);
    await page.waitForSelector(stop, { hidden: true, timeout: 5000 });
    check('environment actions call GitLab Jobs and Environments APIs and refresh the card',
      fixture.actions.has('deploy') && fixture.actions.has('stop') &&
      !await page.$(`${card} a[href="${previewApp}"]`) &&
      !await page.$('dialog[open]'));

    const historyPath = '/repository/1/environments/72';
    const panel = '.mr-environment-history-popover:popover-open';
    const history = 'table[aria-label="История деплоев"]';
    const trigger = `${rows} a[href^="${historyPath}"]`;
    const waitForHistory = () => page.waitForSelector(history, { visible: true, timeout: 5000 });
    await page.click(trigger);
    await page.waitForSelector(`${panel} ${history}`, { visible: true, timeout: 5000 });
    check('an environment opens a deployment popover without leaving the MR',
      new URL(page.url()).pathname === '/repository/1/merge-requests/156' &&
      await page.$eval(history, table => Boolean(table.querySelector('[aria-label="Деплой #202"]')) &&
        table.textContent.includes('e1a5e9c0') && !table.textContent.includes('unrelated') &&
        Boolean(table.querySelector('a[href*="pipeline=4821"]'))));
    await page.click(`${panel} button[aria-label="Следующая страница"]`);
    await page.waitForSelector(`${panel} [aria-label="Деплой #200"]`, { timeout: 5000 });
    check('popover history switches pages',
      (await page.$$(`${history} tbody tr`)).length === 1);
    await page.keyboard.press('Escape');
    await page.waitForSelector(panel, { hidden: true, timeout: 5000 });
    await page.waitForFunction((selector) => document.querySelector(selector)?.getAttribute('aria-expanded') === 'false',
      { timeout: 5000 }, trigger);
    check('Escape dismisses the popover', true);

    const dialog = 'dialog[open][aria-labelledby="command-palette-title"]';
    await page.click('.workbench-command');
    await page.waitForSelector(dialog);
    await page.keyboard.type('https://gitlab.mock/group/alpha/-/environments/72?tab=deployment-history');
    await page.keyboard.press('Enter');
    await waitForHistory();
    check('the command palette opens the original GitLab deployment history URL',
      new URL(page.url()).pathname === historyPath && !await page.$(dialog));
    await page.click(`${history} a[href*="commit=e1a5e9c0a1"]`);
    await page.waitForFunction(() => location.pathname === '/repository/1/files' &&
      new URLSearchParams(location.search).get('commit') === 'e1a5e9c0a1');
    check('the deployment hash opens Files at the deployed commit', true);
    await page.goto(base + historyPath);
    await waitForHistory();
    await page.click(`${history} a[title="ba5eba11"]`);
    await page.waitForFunction(() => location.pathname === '/repository/2/files' &&
      new URLSearchParams(location.search).get('commit') === 'ba5eba11');
    check('a cross-project deployment hash opens Files in its commit repository', true);

    await open();
    const foreign = `${rows}:nth-child(3) a[href*="/group/platform/beta/"]`;
    await page.waitForSelector(foreign, { visible: true, timeout: 5000 });
    await page.click(foreign);
    await page.waitForFunction((selector) =>
      document.querySelector(selector)?.textContent.includes('Деплоев пока нет') &&
      location.pathname === '/repository/1/merge-requests/156', { timeout: 5000 }, panel);
    await page.click(`${panel} a[href^="/repository/2/environments/73"]`);
    await page.waitForFunction(() => location.pathname === '/repository/2/environments/73' &&
      document.querySelector('#environment-heading')?.textContent === 'stage',
      { timeout: 5000 });
    check('a cross-project popover can open the environment page', true);

    fixture.setMode('fallback');
    await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
    await open();
    await page.waitForSelector(`${card} button[aria-label="Развернуть в fallback dev"]`, { timeout: 5000 });
    check('REST fallback shows deploy and stop only where GitLab grants permission',
      await page.$eval(card, el => el.textContent.includes('fallback preview') &&
        el.textContent.includes('fallback protected') && !el.textContent.includes('unrelated deployment') &&
        Boolean(el.querySelector('button[aria-label="Остановить fallback dev"]')) &&
        el.querySelectorAll('.mr-pipeline-environment button').length === 2 &&
        el.scrollWidth <= el.clientWidth + 1));
  } finally {
    fixture.setMode(false);
    await page.setViewport(viewport);
  }
}
