export async function swipeHistory(page, deltaX, selector) {
  await page.evaluate((deltaX, selector) => {
    const target = selector
      ? document.querySelector(selector)
      : document.documentElement;
    const wheel = (deltaX, wheelDeltaX) => {
      const input = new WheelEvent('wheel', { bubbles: true, deltaX });
      Object.defineProperties(input, {
        wheelDeltaX: { value: wheelDeltaX },
        wheelDeltaY: { value: 0 },
      });
      target.dispatchEvent(input);
    };

    for (let i = 0; i < 4; i++) wheel(deltaX, -deltaX);
    wheel(Math.sign(deltaX) * 12, 0);
  }, deltaX, selector);
}

export async function checkHistoryGestures({ browser, base, check }) {
  const page = await browser.newPage();
  const preview = '.history-gesture-indicator';
  try {
    await page.evaluateOnNewDocument(() => {
      window.githomeDesktop = { platform: 'linux' };
    });
    await page.setViewport({ width: 1100, height: 690 });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.workbench-header');
    await page.evaluate(() => {
      history.pushState({ idx: 1, key: 'gesture-fixture', usr: null }, '', '?trackpad=next');
    });
    await page.mouse.move(1020, 570);

    for (let i = 0; i < 4; i++) await page.mouse.wheel({ deltaX: -35 });
    check('ordinary horizontal wheel scrolling keeps the current page and shows no arrow',
      await page.evaluate(preview => !document.querySelector(preview) && location.search === '?trackpad=next', preview));

    await new Promise(resolve => setTimeout(resolve, 200));
    await swipeHistory(page, -35);
    await page.waitForFunction(() => !location.search, { timeout: 2000 });
    const back = await page.waitForSelector(
      preview + '[data-direction="back"][data-committed="true"]', { timeout: 1500 },
    );
    check('a confirmed back gesture shows the arrow on the left',
      await back.evaluate(el => el.getBoundingClientRect().left < 30));

    await page.waitForSelector(preview, { hidden: true, timeout: 1500 });
    await new Promise(resolve => setTimeout(resolve, 30));
    await swipeHistory(page, 35);
    await page.waitForFunction(() => location.search === '?trackpad=next', { timeout: 2000 });
    const forward = await page.waitForSelector(
      preview + '[data-direction="forward"][data-committed="true"]', { timeout: 1500 },
    );
    check('a confirmed forward gesture shows the arrow on the right',
      await forward.evaluate(el => innerWidth - el.getBoundingClientRect().right < 30));

    await page.waitForSelector(preview, { hidden: true, timeout: 1500 });
    await page.evaluate(() => {
      const scroller = document.createElement('div');
      scroller.id = 'gesture-scroll-fixture';
      scroller.style.cssText = 'position:fixed;left:10px;top:10px;width:200px;height:100px;z-index:999;overflow-x:auto';
      const content = document.createElement('div');
      content.style.cssText = 'width:600px;height:90px';
      scroller.append(content);
      document.body.append(scroller);
      scroller.scrollLeft = 50;
    });
    await page.mouse.move(110, 60);
    await page.mouse.wheel({ deltaX: -80 });
    await page.waitForFunction(() => document.querySelector('#gesture-scroll-fixture').scrollLeft === 0);
    await new Promise(resolve => setTimeout(resolve, 200));
    await swipeHistory(page, -35, '#gesture-scroll-fixture');
    check('horizontal scroll areas keep the gesture at the scroll edge',
      await page.evaluate(preview => !document.querySelector(preview) && location.search === '?trackpad=next', preview));
  } finally {
    await page.close();
  }
}
