const primaryId = 4821;
const parentId = 4820;
const childId = 4823;
const triggerId = 2013;
const protectedId = 2009;
const replayId = 2010;
const previousAttemptId = 1980;
const confirmation = 'Replay the server image job?';
const currentCommitSubject = 'Fix pipeline dependency graph';
const previousCommitSubject = 'Keep older pipeline history';
const triggerName = 'deploy:downstream';
const stageNames = ['prepare', 'test', 'build-front', 'deploy-front', 'build-server-image', 'deploy'];

const build = (id, name, stage, status = 'success') => ({
  id, name, stage, status, web_url: `https://gitlab.mock/group/alpha/-/jobs/${id}`,
});

const protectedDeploy = build(protectedId, 'protected-deploy', 'deploy-front', 'manual');
const serverImage = build(replayId, 'build-server-image', 'build-server-image');
const queuedDeploy = build(2011, 'deploy-feature', 'deploy-front', 'created');
const builds = [
  build(2001, 'prepare', 'prepare'),
  build(2002, 'lint', 'test'),
  build(2003, 'smoke', 'test'),
  build(2004, 'tests', 'test'),
  build(2005, 'types', 'test'),
  build(2006, 'build-front', 'build-front'),
  build(2007, 'build-front-feature', 'build-front'),
  build(2008, 'deploy-dev', 'deploy-front', 'manual'),
  protectedDeploy,
  serverImage,
  queuedDeploy,
  build(2012, 'deploy-stage', 'deploy-front', 'manual'),
];
const trigger = build(triggerId, triggerName, 'deploy');
const childBuild = build(2014, 'child-deploy', 'deploy', 'manual');
const oldBuild = build(previousAttemptId, 'build-server-image', 'build-server-image', 'failed');
const graphPage = (nodes) => ({ nodes, pageInfo: { hasNextPage: false, endCursor: null } });
const graphJob = (job, options = {}) => ({
  name: job.name,
  id: `gid://gitlab/Ci::${job.id === triggerId ? 'Bridge' : 'Build'}/${job.id}`,
  kind: job.id === triggerId ? 'BRIDGE' : 'BUILD',
  status: job.status.toUpperCase(),
  stage: { name: job.stage },
  schedulingType: options.needs ? 'dag' : 'stage',
  needs: graphPage((options.needs ?? []).map(name => ({ name }))),
  detailedStatus: { action: options.action ? {
    path: `/group/alpha/-/jobs/${job.id}/${options.action}`,
    icon: options.action,
    method: 'post',
    confirmationMessage: options.confirmation,
  } : null },
  downstreamPipeline: options.downstreamPipeline,
});
const relation = (run, name) => ({
  id: `gid://gitlab/Ci::Pipeline/${run.id}`,
  project: { id: 'gid://gitlab/Project/1', fullPath: 'group/alpha' },
  status: run.status.toUpperCase(),
  path: new URL(run.web_url).pathname,
  source: run.source,
  ref: run.ref,
  sha: run.sha,
  name,
  cancelable: ['manual', 'running'].includes(run.status),
  retryable: run.status === 'canceled',
  userPermissions: { cancelPipeline: true, updatePipeline: true },
});

const suite = {
  name: 'browser-suite', total_count: 278, total_time: 14.7,
  success_count: 277, failed_count: 1, skipped_count: 0, error_count: 0,
};
const testSummary = {
  total: { count: 278, time: 14.7, success: 277, failed: 1, skipped: 0, error: 0 },
  test_suites: [suite],
};
const testReport = {
  test_suites: [{
    ...suite,
    test_cases: Array.from({ length: 278 }, (_, i) => ({
      name: i === 0 ? 'renders child pipeline' : `checks fixture ${i}`,
      status: i === 0 ? 'failed' : 'success',
      classname: 'Pipeline graph',
      file: 'pipeline.spec.ts',
      execution_time: 0.05,
      stack_trace: i === 0 ? 'Expected child pipeline to be reachable' : null,
    })),
  }],
};

export function createPipelineParityFixture(baseRun) {
  let enabled = false;
  let replayed = false;
  let childStatus = 'manual';
  const makeRun = (id, source) => ({
    ...baseRun, id, source, web_url: `https://gitlab.mock/group/alpha/-/pipelines/${id}`,
  });
  const childRun = () => ({ ...makeRun(childId, 'parent_pipeline'), status: childStatus });
  const parentRun = makeRun(parentId, 'push');
  const primaryPath = `/api/v4/projects/1/pipelines/${primaryId}`;
  const childPath = `/api/v4/projects/1/pipelines/${childId}`;

  return {
    setEnabled(value) {
      enabled = value;
      replayed = false;
      childStatus = 'manual';
    },
    route(path, postData, method) {
      if (!enabled) return;
      if (path === `/api/v4/projects/1/repository/commits/${baseRun.sha}`)
        return { message: `${currentCommitSubject}\n\nKeep all existing stages.` };
      if (path === '/api/v4/projects/1/repository/commits/previous-sha')
        return { message: previousCommitSubject };
      const replayBuild = replayed ? { ...serverImage, status: 'pending' } : serverImage;
      if (path === `${primaryPath}/jobs`)
        return builds.map(job => job.id === replayId ? replayBuild : job);
      if (path === `${primaryPath}/bridges`)
        return [{ ...trigger, downstream_pipeline: childRun() }];
      if (path === `${primaryPath}/test_report_summary`) return testSummary;
      if (path === `${primaryPath}/test_report`) return testReport;
      if (path === childPath) return childRun();
      if (path === `${childPath}/jobs`) return [childBuild];
      if (method === 'POST' && path === `${childPath}/cancel`) {
        childStatus = 'canceled';
        return childRun();
      }
      if (method === 'POST' && path === `${childPath}/retry`) {
        childStatus = 'running';
        return childRun();
      }
      if (path === `/api/v4/projects/1/jobs/${replayId}/play` && method === 'POST') {
        replayed = true;
        return { ...replayBuild, status: 'pending' };
      }
      if (path !== '/api/graphql') return;
      const { query, variables } = JSON.parse(postData ?? '{}');
      if (!query?.includes('query PipelineGraphMetadata') &&
          !query?.includes('query PipelineJobHistory')) return;
      const id = Number(variables.id.split('/').at(-1));
      if (query.includes('query PipelineJobHistory')) {
        const attempts = id === primaryId
          ? [{ ...graphJob(oldBuild), retried: true }]
          : [];
        return { data: { project: { pipeline: { jobs: graphPage(attempts) } } } };
      }
      if (id === primaryId) {
        const stages = graphPage(stageNames.map(name => ({
          name,
          detailedStatus: { action: null },
        })));
        const scheduled = graphJob(queuedDeploy, { action: 'cancel' });
        const jobs = graphPage([
          graphJob(builds[0], { needs: [] }),
          graphJob(builds[1], { needs: ['prepare'] }),
          graphJob(protectedDeploy),
          scheduled,
          graphJob(replayBuild, replayed
            ? { action: 'cancel', needs: ['lint'] }
            : { action: 'play', confirmation, needs: ['lint'] }),
          graphJob(trigger, { action: 'retry', downstreamPipeline: relation(childRun(), triggerName) }),
        ]);
        const manualJobs = graphPage([{ id: scheduled.id }]);
        return { data: { project: { pipeline: { stages, jobs, manualJobs, totalJobs: 14, upstream: relation(parentRun, 'parent-run') } } } };
      }
      if (id === childId) {
        const stages = graphPage([{ name: 'deploy' }]);
        const jobs = graphPage([graphJob(childBuild, { action: 'play' })]);
        return { data: { project: { pipeline: { stages, jobs, upstream: relation(baseRun, 'parent-run') } } } };
      }
    },
  };
}

async function checkScheduledPlay(page, button, check) {
  // Dev queues jobs through a local endpoint. Web builds keep the same queue in memory.
  const restore = await page.evaluateHandle(() => {
    const original = window.fetch;
    let jobs = [];
    window.fetch = (input, init) => {
      if (input !== '/githome-api/scheduled-plays') return original(input, init);
      const { operation, jobId } = JSON.parse(init.body);
      if (operation === 'add') jobs = [{ id: jobId, playing: false }];
      if (operation === 'cancel') jobs = [];
      return Promise.resolve(Response.json({ jobs, errors: [] }));
    };
    return () => { window.fetch = original; };
  });
  try {
    const waitForClock = async queued => {
      const selector = `${button}[aria-pressed="${queued}"]:not(:disabled)`;
      await page.waitForSelector(selector, { visible: true, timeout: 5000 });
      return page.$eval(selector + ' path:last-of-type', hand => getComputedStyle(hand).animationName);
    };
    const initial = await waitForClock(false);
    await page.locator(button + '[aria-pressed]:not(:disabled)').setTimeout(5000).click();
    const queued = await waitForClock(true);
    await page.locator(button + '[aria-pressed]:not(:disabled)').setTimeout(5000).click();
    const cancelled = await waitForClock(false);
    check('the clock spins while a job is queued and stops when the same button cancels it',
      initial === 'none' && queued === 'spin' && cancelled === 'none');
  } finally {
    await restore.evaluate(reset => reset());
    await restore.dispose();
  }
}

export async function checkPipelineParity({ page, base, check, fixture }) {
  const previousViewport = page.viewport();
  const manager = '.pipeline-manager[open]';
  const jobDialog = 'dialog.pipeline-job-dialog[open]';
  const graph = `${manager} .pipeline-graph`;
  const relations = `${manager} .pipeline-relations`;
  const childButton = `${relations} button[aria-label^="Открыть пайплайн #${childId} ·"]`;
  const trigger = 'section[aria-label="Пайплайн MR"] button[aria-haspopup="dialog"]';
  const tab = (name) => `${manager} button[role="tab"][id$="-${name}"]`;
  const job = (id) => `[data-pipeline-job-id="${id}"]`;
  const action = (id) => `${manager} ${job(id)} button.pipeline-graph-action`;
  const graphControls = `${manager} div:has(> .pipeline-graph) > div:first-child`;
  const graphRight = `${graphControls} button[aria-label]:last-child:not(:disabled)`;
  fixture.setEnabled(true);
  try {
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(base + '/repository/1/merge-requests/156', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(trigger, { visible: true, timeout: 5000 });
    const copyLink = 'button[aria-label="Скопировать ссылку"]';
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text) => { window.copiedText = text; },
      });
    });
    await page.click(`section[aria-label="Пайплайн MR"] ${copyLink}`);
    await page.waitForFunction(() => window.copiedText === 'https://gitlab.mock/group/alpha/-/pipelines/4821',
      { timeout: 3000 });
    check('the MR pipeline card copies the URL without opening the manager', !await page.$(manager));
    const stage = `${trigger} .pipeline-stage-chain-node`;
    await page.waitForSelector(stage, { visible: true, timeout: 5000 });
    await page.click(stage);
    await page.waitForSelector(manager, { visible: true, timeout: 5000 });
    const previousRun = `${manager} li:has([data-pipeline-id="4818"])`;
    const commitInfo = `${manager} .pipeline-manager-meta`;
    const copySha = 'button[aria-label="Скопировать SHA коммита"]';
    await page.waitForFunction((meta, row, current, previous) =>
      document.querySelector(meta)?.textContent.includes(current) &&
      document.querySelector(row)?.textContent.includes(previous),
    { timeout: 5000 }, commitInfo, previousRun, currentCommitSubject, previousCommitSubject);
    check('the MR pipeline manager has no manual refresh button',
      !await page.$(`${manager} button[aria-label="Обновить"]`));
    check('history links the short SHA to Files with the full commit', await page.$eval(
      `${previousRun} a[href*="commit="]`, link =>
        link.textContent === 'previous' &&
        new URL(link.href).searchParams.get('commit') === 'previous-sha',
    ));
    await page.click(`${previousRun} ${copySha}`);
    check('copying a history SHA copies the full value without changing the selected run',
      await page.$eval(`${manager} [data-pipeline-id="${primaryId}"]`, button =>
        window.copiedText === 'previous-sha' && button.getAttribute('aria-current') === 'true'));
    check('opening the manager isolates the underlying workbench',
      await page.$eval('.workbench-main', el => getComputedStyle(el).isolation === 'isolate'));
    await page.waitForFunction((selector, stages) => {
      const graph = document.querySelector(selector);
      return graph?.querySelectorAll('[data-pipeline-job-id]').length === 13 &&
        [...graph.querySelectorAll('.pipeline-graph-stage h3')].map(el => el.textContent).join() === stages.join();
    }, { timeout: 7000 }, graph, stageNames);
    await page.waitForSelector(childButton, { visible: true, timeout: 5000 });
    await page.waitForFunction(selector =>
      document.querySelectorAll(`${selector} .pipeline-relation`).length === 2,
    { timeout: 5000 }, relations);

    check('the relationship bar places the parent left of the child, with inline copy buttons',
      await page.$eval(relations, (el, graphSelector, copySelector) => {
        const graph = document.querySelector(graphSelector);
        const [parent, child] = el.querySelectorAll('section');
        const buttonsAreInline = [parent, child].every(section => {
          const title = section.querySelector('.pipeline-relation-title').getBoundingClientRect();
          const copy = section.querySelector(copySelector).getBoundingClientRect();
          return title.right <= copy.left && title.top < copy.bottom && copy.top < title.bottom;
        });
        return graph.scrollLeft === 0 &&
          el.getBoundingClientRect().bottom <= graph.getBoundingClientRect().top &&
          parent.getBoundingClientRect().right <= child.getBoundingClientRect().left &&
          buttonsAreInline && !el.querySelector('a');
      }, graph, copyLink));
    const relationCopies = await page.$$(`${relations} ${copyLink}`);
    for (const [index, id] of [4820, 4823].entries()) {
      await relationCopies[index].click();
      await page.waitForFunction(url => window.copiedText === url, { timeout: 3000 },
        `https://gitlab.mock/group/alpha/-/pipelines/${id}`);
    }
    check('the relationship bar copies each related GitLab pipeline URL', true);
    check('all six stages fit in the desktop graph with readable task rows',
      await page.$eval(graph, el => {
        const row = el.querySelector('.pipeline-graph-job-name');
        return el.scrollWidth <= el.clientWidth &&
          el.querySelectorAll('.pipeline-graph-stage').length === 6 &&
          row.offsetHeight >= 36 && parseFloat(getComputedStyle(row).fontSize) >= 14;
      }));
    check('the manual status uses two equal pause bars centered inside the circle',
      await page.$eval(`${graph} ${job(protectedId)} [role="img"]`, icon => {
        const circle = icon.getBoundingClientRect();
        const [left, right] = [...icon.querySelectorAll('rect')].map(bar => bar.getBoundingClientRect());
        return left && right && left.width === right.width && left.height === right.height &&
          left.top === right.top &&
          Math.abs(left.left + right.right - circle.left - circle.right) < 0.1 &&
          Math.abs(left.top + left.bottom - circle.top - circle.bottom) < 0.1;
      }));
    await page.setViewport({ width: 1920, height: 1080 });
    check('a long trigger name wraps at the colon without splitting its last word',
      await page.$eval(`${graph} ${job(triggerId)} .pipeline-graph-job-label`, (el, name) => {
        const lines = [...el.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
          .map(node => {
            const range = document.createRange();
            range.selectNodeContents(node);
            return range.getClientRects().length;
          });
        return el.textContent === name && lines.length === 2 && lines.every(count => count === 1);
      }, triggerName));
    check('the status and action icons align with the first line of a wrapped job',
      await page.$eval(`${graph} ${job(triggerId)}`, row => {
        const status = row.querySelector('[role="img"]').getBoundingClientRect();
        const action = row.querySelector('.pipeline-graph-action').getBoundingClientRect();
        const label = row.querySelector('.pipeline-graph-job-label');
        const range = document.createRange();
        range.selectNodeContents(label.firstChild);
        const line = range.getBoundingClientRect();
        return status.top === action.top &&
          Math.abs((status.top + status.bottom - line.top - line.bottom) / 2) <= 2;
      }));
    check('the pipeline manager is centered and capped at 1600px in a wide window',
      await page.$eval(manager, el => {
        const bounds = el.getBoundingClientRect();
        return bounds.width === 1600 && bounds.left === window.innerWidth - bounds.right;
      }));
    await checkScheduledPlay(page, action(queuedDeploy.id), check);
    await page.setViewport({ width: 1024, height: 800 });
    await page.waitForSelector(graphRight, { visible: true, timeout: 5000 });
    await page.click(graphRight);
    await page.waitForFunction(selector => document.querySelector(selector)?.scrollLeft > 0, { timeout: 3000 }, graph);
    check('the compact graph can still scroll to hidden stages in a narrower window', true);
    await page.setViewport({ width: 1280, height: 800 });

    await page.click(`${graphControls} [role="group"] button[aria-pressed="false"]`);
    await page.click(`${graphControls} input[type="checkbox"]`);
    const edges = `${graph} [data-view="dependencies"] svg.pipeline-graph-dependency-lines path`;
    await page.waitForSelector(edges, { timeout: 5000 });
    check('switching to job dependencies preserves jobs and renders dependency edges',
      await page.$eval(graph, el => el.querySelectorAll('[data-pipeline-job-id]').length === 13));

    const attempts = `${jobDialog} select[aria-label="Попытки запуска"]`;
    await page.click(`${graph} ${job(replayId)} button.pipeline-graph-job-name`);
    await page.waitForSelector(`${attempts} option[value="${previousAttemptId}"]`, { timeout: 5000 });
    const status = await page.waitForSelector(`${jobDialog} > header h2 + span`, { timeout: 5000 });
    const oldTrace = page.waitForResponse(response =>
      new URL(response.url()).pathname.endsWith(`/jobs/${previousAttemptId}/trace`), { timeout: 5000 });
    await page.select(attempts, String(previousAttemptId));
    await oldTrace;
    const showedFailure = await status.evaluate(el => el.isConnected && el.textContent === 'Ошибка');
    check('a job opened from the graph can switch to the status and log of an earlier attempt',
      await page.$eval(attempts, el => el.selectedOptions[0]?.textContent.includes('Предыдущая попытка')) &&
      await page.$eval(`${jobDialog} > header`, el =>
        el.textContent.includes('Ошибка')) &&
      await page.$eval(`${graph} ${job(replayId)} button.pipeline-graph-job-name`, el =>
        el.dataset.selected === 'true'));
    await page.select(attempts, String(replayId));
    check('switching attempts updates the same job status element',
      showedFailure && await status.evaluate(el => el.isConnected && el.textContent === 'Успешно'));
    await status.dispose();
    check('the same attempt picker returns to the current job',
      await page.$eval(attempts, el => el.selectedOptions[0]?.textContent.includes('Текущая попытка')));
    await page.mouse.click(1, 1);
    await page.waitForSelector(jobDialog, { hidden: true, timeout: 3000 });

    await page.click(tab('jobs'));
    await page.waitForSelector(`${manager} .pipeline-jobs-list ${job(previousAttemptId)}`, { timeout: 5000 });
    check('Jobs includes historical attempts and respects permissions on current jobs',
      await page.$eval(tab('jobs'), el => el.textContent.includes('14')) &&
      await page.$$eval(`${manager} .pipeline-jobs-list > li`, jobs => jobs.length === 14) &&
      !await page.$(tab('failed')) &&
      !await page.$(action(previousAttemptId)) &&
      !await page.$(action(protectedId)) &&
      await page.$eval(action(replayId), el => el.getAttribute('aria-label').startsWith('Запустить')));
    await page.click(`${manager} .pipeline-jobs-list ${job(previousAttemptId)} button.pipeline-graph-job-name`);
    await page.waitForSelector(jobDialog, { visible: true, timeout: 5000 });
    check('a historical job from the Jobs tab opens in the same modal on its own attempt',
      await page.$eval(attempts, (el, id) => Number(el.value) === id, previousAttemptId));
    await page.click(`${jobDialog} button[aria-label="Закрыть"]`);
    await page.waitForSelector(jobDialog, { hidden: true, timeout: 3000 });
    await page.click(tab('pipeline'));
    await page.click(`${graphControls} [role="group"] button[aria-pressed="false"]`);
    const replayStage = `${graph} .pipeline-graph-stage-header button[aria-label="Запустить ручные задачи этапа build-server-image"]`;
    await page.waitForSelector(replayStage, { timeout: 5000 });
    let confirmed = false;
    const confirmReplay = async dialog => {
      confirmed = dialog.message() === confirmation;
      await dialog.accept();
    };
    page.once('dialog', confirmReplay);
    try {
      const [replay] = await Promise.all([
        page.waitForResponse(response =>
          new URL(response.url()).pathname.endsWith(`/jobs/${replayId}/play`) &&
          response.request().method() === 'POST', { timeout: 5000 }),
        page.click(replayStage),
      ]);
      check('stage launch confirms and replays a successful manual job even without a GitLab stage action',
        replay.ok() && confirmed);
    } finally {
      page.off('dialog', confirmReplay);
    }

    const tests = tab('tests');
    await page.waitForFunction(selector => document.querySelector(selector)?.textContent.includes('278'),
      { timeout: 5000 }, tests);
    await page.click(tests);
    const reportSuite = await page.waitForFunction(selector =>
      [...document.querySelectorAll(`${selector} table button`)].find(el => el.textContent === 'browser-suite'),
    { timeout: 5000 }, manager);
    await reportSuite.asElement().click();
    await page.waitForFunction(selector => document.querySelector(`${selector} table tbody`)?.textContent.includes('renders child pipeline'),
      { timeout: 5000 }, manager);
    check('Tests shows the GitLab count, suite and individual test cases', true);

    await page.click(tab('pipeline'));
    for (const [action, label] of [['cancel', 'Остановить'], ['retry', 'Повторить']]) {
      const selector = `${relations} button[aria-label="${label} пайплайн #${childId}"]`;
      await page.waitForSelector(selector, { timeout: 5000 });
      const [response] = await Promise.all([
        page.waitForResponse(response =>
          new URL(response.url()).pathname.endsWith(`/pipelines/${childId}/${action}`) &&
          response.request().method() === 'POST', { timeout: 5000 }),
        page.click(selector),
      ]);
      check(`the downstream card can ${action} the child pipeline using its own ID`, response.ok());
    }
    await page.setViewport({ width: 390, height: 800 });
    await page.waitForSelector(childButton, { visible: true, timeout: 5000 });
    check('the relationship bar stacks on narrow screens without horizontal overflow',
      await page.$eval(relations, el => {
        const [parent, child] = el.querySelectorAll('section');
        return parent.getBoundingClientRect().bottom <= child.getBoundingClientRect().top &&
          el.scrollWidth <= el.clientWidth;
      }));
    check('the child pipeline button fits within the narrow dialog outside the graph',
      await page.$eval(childButton, (button, managerSelector, graphSelector) => {
        const bounds = button.getBoundingClientRect();
        const dialog = document.querySelector(managerSelector).getBoundingClientRect();
        return bounds.left >= dialog.left && bounds.right <= dialog.right &&
          !button.closest(graphSelector);
      }, manager, graph));
    await page.click(childButton);
    await page.waitForSelector(`${graph} ${job(childBuild.id)}`, { timeout: 5000 });
    check('the downstream card opens the child pipeline and its jobs in the same manager',
      await page.$eval(manager, el => el.textContent.includes('Пайплайн #4823')));
    await page.locator(`${manager} button::-p-text(Назад к пайплайну)`).click();
    await page.waitForSelector(childButton, { visible: true, timeout: 5000 });
    check('returning to the original pipeline keeps the child pipeline shortcut accessible',
      await page.$eval(manager, el => el.textContent.includes('Пайплайн #4821')));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.pipeline-manager-layer'), { timeout: 5000 });
    check('closing the manager restores the workbench',
      await page.$eval('.workbench-main', el => getComputedStyle(el).isolation === 'auto'));
  } catch (error) {
    check('complete pipeline, job and test views match GitLab', false, error.stack ?? String(error));
  } finally {
    fixture.setEnabled(false);
    await page.setViewport(previousViewport);
  }
}
