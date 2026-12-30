const projectPath = '/group/alpha/-';
const devApp = 'https://dev.example.test/';
const previewApp = 'https://preview.example.test/';
const devEnvironment = 'fallback dev/feature/preview-with-a-very-long-environment-name';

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
            environment: { id: 76, name: devEnvironment, external_url: devApp },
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
        const canDeploy = variables?.name === devEnvironment &&
          variables?.job === 'deploy-fallback' && variables?.pipeline === 'gid://gitlab/Ci::Pipeline/4821';
        return { data: { data: { project: {
          environment: { state: 'available', userPermissions: { stopEnvironment: canDeploy } },
          pipeline: variables?.job && {
            job: { id: 'gid://gitlab/Ci::Build/' + (canDeploy ? '9235' : '9237'), canPlayJob: canDeploy },
          },
        } } } };
      }
    },
  };
}

export async function checkPipelineEnvironments({ page, base, check, fixture, screenshotDir }) {
  const viewport = page.viewport();
  const card = 'section[aria-label="Пайплайн MR"].mr-pipeline-card';
  const rows = `${card} .mr-pipeline-environment`;
  const open = () => page.goto(base + '/repository/1/merge-requests/156', { waitUntil: 'domcontentloaded' });
  const useFixture = async mode => {
    // Other scenarios open the same MR too. Its still-fresh offline response
    // must not hide the new mock data when we switch deployment fixtures.
    await page.goto('about:blank');
    const session = await page.createCDPSession();
    try {
      await session.send('Storage.clearDataForOrigin', { origin: new URL(base).origin, storageTypes: 'indexeddb' });
    } finally {
      await session.detach();
    }
    fixture.setMode(mode);
  };
  try {
    await useFixture('native');
    await page.setViewport({ width: 1520, height: 920, deviceScaleFactor: 1.5 });
    await open();
    await page.waitForSelector(`${rows}:nth-child(3)`, { visible: true, timeout: 5000 });
    const chain = `${card} .pipeline-stage-chain[data-size="s"]`;
    await page.waitForSelector(`${chain} .pipeline-stage-chain-overflow`, { visible: true, timeout: 5000 });
    check('the compact MR stage chain shows mixed jobs, running stage and overflow',
      await page.$eval(chain, element => {
        const nodes = [...element.querySelectorAll('.pipeline-stage-chain-node')];
        const description = document.getElementById(element.closest('button').getAttribute('aria-describedby'));
        return nodes.length === 5 && nodes[0].style.background.includes('conic-gradient') &&
          nodes[3].hasAttribute('data-running') && nodes[3].title.includes('package —') &&
          nodes[4].textContent === '+2' && nodes[4].title.includes('publish, notify') &&
          !element.querySelector('.pipeline-stage-chain-job') && description?.textContent.includes('notify');
      }));
    check('MR pipeline has its own status card, commit, stages and three environments',
      await page.$eval(card, (el, dev, preview) => el.dataset.tone === 'success' &&
        el.querySelector('a[href*="commit=head-sha"]')?.textContent === 'head-sha' &&
        Boolean(el.querySelector('a[href="' + dev + '"]')) &&
        Boolean(el.querySelector('a[href="' + preview + '"]')), devApp, previewApp) &&
      !await page.$('section[aria-label="Пайплайн ветки"] .mr-pipeline-environment'));
    check('the copy button stays beside the pipeline number on a compact card',
      await page.$eval(`${card} h3`, heading => {
        const number = heading.querySelector('.font-mono').getBoundingClientRect();
        const copy = heading.querySelector('button').getBoundingClientRect();
        return copy.left >= number.right && copy.top < number.bottom && copy.bottom > number.top;
      }));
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

    await useFixture('fallback');
    await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
    await open();
    await page.waitForSelector(`${card} button[aria-label="Развернуть в ${devEnvironment}"]`, { timeout: 5000 });
    check('REST fallback shows deploy and stop only where GitLab grants permission',
      await page.$eval(card, (el, name) => el.textContent.includes('fallback preview') &&
        el.textContent.includes('fallback protected') && !el.textContent.includes('unrelated deployment') &&
        Boolean(el.querySelector(`button[aria-label="Остановить ${name}"]`)) &&
        el.querySelectorAll('.mr-pipeline-environment button').length === 2 &&
        el.scrollWidth <= el.clientWidth + 1, devEnvironment));
    check('narrow pipeline rows keep names, dates and actions on one line',
      await page.$$eval(rows, elements => elements.every(row => {
        const bounds = row.getBoundingClientRect();
        const middle = bounds.top + bounds.height / 2;
        return [...row.querySelectorAll('a, button, time')].every(item => {
          const rect = item.getBoundingClientRect();
          return rect.width > 0 && rect.left >= bounds.left && rect.right <= bounds.right &&
            rect.top < middle && rect.bottom > middle;
        });
      })));
    check('a long name keeps its tooltip and all three actions',
      await page.$eval(`${rows} a[href="${devApp}"]`, (app, name) => {
        const row = app.closest('li');
        const link = row.querySelector('a[aria-haspopup="dialog"]');
        return link.title === name && link.scrollWidth > link.clientWidth &&
          getComputedStyle(link).textOverflow === 'ellipsis' &&
          row.querySelectorAll('.mr-pipeline-environment-action[aria-label][title]').length === 3;
      }, devEnvironment));
  } finally {
    fixture.setMode(false);
    await page.goto('about:blank');
    await page.setViewport(viewport);
  }
}
