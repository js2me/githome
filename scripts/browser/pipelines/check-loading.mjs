import assert from 'node:assert/strict';

export async function checkPipelineLoading({ page, base, check }) {
  const { identifier } = await page.evaluateOnNewDocument(() => {
    const fetch = window.fetch.bind(window);
    const first = new Promise(resolve => { window.releaseSummaries = resolve; });
    const last = new Promise(resolve => { window.failRemainingJobs = resolve; });
    window.fetch = async (input, init) => {
      if (!init?.body?.includes?.('query PipelineJobSummaries')) return fetch(input, init);
      const { variables } = JSON.parse(init.body);
      if (variables.after0 === 'pending-jobs') {
        await last;
        return Response.json({ errors: [{ message: 'Jobs unavailable' }] });
      }
      await first;
      const result = await (await fetch(input, init)).json();
      const second = result.data.project.run1;
      if (second) second.jobs.pageInfo = { hasNextPage: true, endCursor: 'pending-jobs' };
      return Response.json(result);
    };
  });
  try {
    await page.setViewport({ width: 390, height: 780, hasTouch: true, isMobile: true });
    await page.goto(`${base}/repository/1/pipelines`, { waitUntil: 'domcontentloaded' });
    const options = { visible: true, timeout: 5000 };
    const first = '.pipeline-run:first-child .pipeline-stage-chain';
    const second = '.pipeline-run:nth-child(2) .pipeline-status';
    await page.waitForSelector(`${second} [aria-busy="true"]`, options);
    const height = await page.$eval(first, chain => {
      const nodes = [...chain.querySelectorAll('.pipeline-stage-chain-node')];
      const button = chain.closest('button');
      const description = document.getElementById(button.getAttribute('aria-describedby'));
      if (nodes.length !== 4 || !description?.textContent.includes('Загружаем задания')) return 0;
      if (nodes.some(node => getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        getComputedStyle(node).boxShadow === 'none' ||
        getComputedStyle(node, '::after').animationName !== 'none')) return 0;
      return chain.getBoundingClientRect().height;
    });
    assert.ok(height, 'the loading chain should have four static outlines and an accessible description');
    await page.click(first);
    await page.waitForSelector('dialog[open]', options);
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]', { hidden: true, timeout: 5000 });
    await page.evaluate(() => window.releaseSummaries());
    await page.waitForSelector(`${first} .pipeline-stage-chain-job`, options);
    assert.equal(await page.$eval(first, chain => chain.getBoundingClientRect().height), height);
    assert.ok(await page.$(`${second} [aria-busy="true"]`));
    await page.evaluate(() => window.failRemainingJobs());
    await page.waitForSelector(`${second} > span`, options);
    assert.ok(await page.$(`${first} .pipeline-stage-chain-job`));
    assert.equal(await page.$(`${second} .pipeline-stage-chain`), null);
    check('loading chains open on mobile and completed rows survive a later page failure', true);
  } finally {
    await page.removeScriptToEvaluateOnNewDocument(identifier);
  }
}
