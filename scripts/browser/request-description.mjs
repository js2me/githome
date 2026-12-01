const paragraphs = [
  '<strong>Что изменилось.</strong> Обновление конфигурации перенесено в общий модуль. Настройки применяются без перезагрузки приложения, а состояние открытых вкладок сохраняется.',
  '<strong>Зачем.</strong> Раньше каждый раздел самостоятельно загружал настройки. Из-за этого при переключении разделов повторялись запросы и часть интерфейса обновлялась с задержкой.',
  '<strong>Совместимость.</strong> Формат конфигурации остался прежним. Уже сохранённые настройки, пользовательские фильтры и ссылки продолжают работать без миграции.',
  '<strong>Обработка ошибок.</strong> Если сервер недоступен, приложение продолжает использовать последнюю рабочую версию настроек. Повторную загрузку можно запустить из уведомления.',
  '<strong>Проверка.</strong> После смены настроек убедитесь, что открытые вкладки остались на месте, активный фильтр не сбросился, а список файлов обновился.',
  '<strong>Производительность.</strong> Параллельные запросы теперь объединяются. Если несколько разделов запрашивают одну конфигурацию, сервер получает только один запрос.',
  '<strong>Выкатка.</strong> Изменение не требует новых переменных окружения или отдельного шага деплоя. При откате предыдущая версия прочитает те же настройки.',
];

export const descriptionFixture = paragraphs
  .map(paragraph => paragraph.replaceAll(/<[^>]+>/g, ''))
  .join('\n\n');
export const descriptionFixtureHtml = paragraphs.map(paragraph => `<p>${paragraph}</p>`).join('') +
  '<p><a href="https://gitlab.mock/group/alpha/-/wikis/configuration">Документация по конфигурации</a></p>';

export async function checkRequestDescription({ page, base, check, screenshotDir }) {
  const viewport = page.viewport();
  const bounds = '[data-mr-description]';
  const preview = `${bounds} .mr-description-preview`;
  const toggle = `${bounds} button[aria-expanded]`;
  const open = iid => page.goto(`${base}/repository/1/merge-requests/${iid}`, { waitUntil: 'domcontentloaded' });

  try {
    await page.setViewport({ width: 1520, height: 920, deviceScaleFactor: 1.5 });
    await open(160);
    await page.waitForSelector(`${toggle}[aria-expanded="false"]`, { visible: true, timeout: 5000 });
    check('long MR description is capped at 400px with a fade', await page.$eval(bounds, element =>
      element.getBoundingClientRect().height === 400 &&
      getComputedStyle(element.firstElementChild).maskImage.includes('linear-gradient')));
    if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/githome-mr-description.png` });

    await page.click(toggle);
    check('Read more reveals the full description without a fade', await page.$eval(preview, element =>
      element.clientHeight > 400 && getComputedStyle(element).maskImage === 'none'));
    await page.click(`${toggle}[aria-expanded="true"]`);
    await page.waitForSelector(`${toggle}[aria-expanded="false"]`, { timeout: 5000 });

    await page.focus(`${preview} a`);
    await page.waitForSelector(`${toggle}[aria-expanded="true"]`, { timeout: 5000 });
    check('focusing a clipped link reveals the description', true);

    await open(156);
    await page.waitForSelector(`${preview} p`, { timeout: 5000 });
    check('short MR descriptions do not show Read more', !await page.$(toggle));
  } finally {
    await page.setViewport(viewport);
  }
}
