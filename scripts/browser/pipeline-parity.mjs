const primaryId = 4821;
const parentId = 4820;
const childId = 4823;
const triggerId = 2013;
const protectedId = 2009;
const replayId = 2010;
const previousAttemptId = 1980;
const confirmation = 'Replay the server image job?';
const triggerName = 'deploy:downstream';
const stageNames = ['prepare', 'test', 'build-front', 'deploy-front', 'build-server-image', 'deploy'];

const build = (id, name, stage, status = 'success') => ({
  id, name, stage, status, web_url: `https://gitlab.mock/group/alpha/-/jobs/${id}`,
});

const protectedDeploy = build(protectedId, 'protected-deploy', 'deploy-front', 'manual');
const serverImage = build(replayId, 'build-server-image', 'build-server-image');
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
  build(2011, 'deploy-feature', 'deploy-front'),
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
        const jobs = graphPage([
          graphJob(builds[0], { needs: [] }),
          graphJob(builds[1], { needs: ['prepare'] }),
          graphJob(protectedDeploy),
          graphJob(replayBuild, replayed
            ? { action: 'cancel', needs: ['lint'] }
            : { action: 'play', confirmation, needs: ['lint'] }),
          graphJob(trigger, { action: 'retry', downstreamPipeline: relation(childRun(), triggerName) }),
        ]);
        return { data: { project: { pipeline: { stages, jobs, totalJobs: 14, upstream: relation(parentRun, 'parent-run') } } } };
      }
      if (id === childId) {
        const stages = graphPage([{ name: 'deploy' }]);
        const jobs = graphPage([graphJob(childBuild, { action: 'play' })]);
        return { data: { project: { pipeline: { stages, jobs, upstream: relation(baseRun, 'parent-run') } } } };
      }
    },
  };
}

export async function checkPipelineParity({ page, base, check, fixture }) {
  const previousViewport = page.viewport();
  const manager = '.pipeline-manager[open]';
  const graph = `${manager} .pipeline-graph`;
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
    await page.click(trigger);
    await page.waitForFunction((selector, stages) => {
      const graph = document.querySelector(selector);
      return graph?.querySelectorAll('[data-pipeline-job-id]').length === 13 &&
        [...graph.querySelectorAll('.pipeline-graph-stage h3')].map(el => el.textContent).join() === stages.join() &&
        graph.querySelectorAll('.pipeline-graph-relation').length === 2;
    }, { timeout: 7000 }, graph, stageNames);

    check('the full GitLab graph includes all 12 builds, the trigger stage and both pipeline relationships',
      await page.$eval(graph, el => el.scrollLeft === 0 &&
        [...el.querySelectorAll('.pipeline-graph-relation a')].map(a => a.pathname).join() ===
        '/group/alpha/-/pipelines/4820,/group/alpha/-/pipelines/4823'));
    await page.click(graphRight);
    await page.waitForFunction(selector => document.querySelector(selector)?.scrollLeft > 0, { timeout: 3000 }, graph);
    check('the graph can scroll right to stages outside its viewport', true);

    await page.click(`${graphControls} [role="group"] button[aria-pressed="false"]`);
    await page.click(`${graphControls} input[type="checkbox"]`);
    const edges = `${graph} [data-view="dependencies"] svg.pipeline-graph-dependency-lines path`;
    await page.waitForSelector(edges, { timeout: 5000 });
    check('switching to job dependencies preserves jobs and renders dependency edges',
      await page.$eval(graph, el => el.querySelectorAll('[data-pipeline-job-id]').length === 13));

    const attempts = `${manager} select[aria-label="Попытки запуска"]`;
    await page.click(`${graph} ${job(replayId)} button.pipeline-graph-job-name`);
    await page.waitForSelector(`${attempts} option[value="${previousAttemptId}"]`, { timeout: 5000 });
    const oldTrace = page.waitForResponse(response =>
      new URL(response.url()).pathname.endsWith(`/jobs/${previousAttemptId}/trace`), { timeout: 5000 });
    await page.select(attempts, String(previousAttemptId));
    await oldTrace;
    check('a job opened from the graph can switch to the status and log of an earlier attempt',
      await page.$eval(attempts, el => el.selectedOptions[0]?.textContent.includes('Предыдущая попытка')) &&
      await page.$eval(`${manager} section:has(select[aria-label="Попытки запуска"]) > header`, el =>
        el.textContent.includes('Ошибка')) &&
      await page.$eval(`${graph} ${job(replayId)} button.pipeline-graph-job-name`, el =>
        el.getAttribute('aria-expanded') === 'true'));
    await page.select(attempts, String(replayId));
    check('the same attempt picker returns to the current job',
      await page.$eval(attempts, el => el.selectedOptions[0]?.textContent.includes('Текущая попытка')));

    await page.click(tab('jobs'));
    await page.waitForSelector(`${manager} .pipeline-jobs-list ${job(previousAttemptId)}`, { timeout: 5000 });
    check('Jobs includes historical attempts and respects permissions on current jobs',
      await page.$eval(tab('jobs'), el => el.textContent.includes('14')) &&
      await page.$$eval(`${manager} .pipeline-jobs-list > li`, jobs => jobs.length === 14) &&
      !await page.$(tab('failed')) &&
      !await page.$(action(previousAttemptId)) &&
      !await page.$(action(protectedId)) &&
      await page.$eval(action(replayId), el => el.getAttribute('aria-label').startsWith('Запустить')));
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
      const selector = `${graph} .pipeline-graph-relation button[aria-label="${label} пайплайн #${childId}"]`;
      await page.waitForSelector(selector, { timeout: 5000 });
      const [response] = await Promise.all([
        page.waitForResponse(response =>
          new URL(response.url()).pathname.endsWith(`/pipelines/${childId}/${action}`) &&
          response.request().method() === 'POST', { timeout: 5000 }),
        page.click(selector),
      ]);
      check(`the downstream card can ${action} the child pipeline using its own ID`, response.ok());
    }
    const childButton = `${graph} .pipeline-graph-relation button[aria-label="Открыть пайплайн #${childId}"]`;
    await page.waitForSelector(childButton, { timeout: 5000 });
    await page.click(childButton);
    await page.waitForSelector(`${graph} ${job(childBuild.id)}`, { timeout: 5000 });
    check('the downstream card opens the child pipeline and its jobs in the same manager',
      await page.$eval(manager, el => el.textContent.includes('Пайплайн #4823')));
    await page.keyboard.press('Escape');
  } catch (error) {
    check('complete pipeline, job and test views match GitLab', false, String(error));
  } finally {
    fixture.setEnabled(false);
    await page.setViewport(previousViewport);
  }
}
