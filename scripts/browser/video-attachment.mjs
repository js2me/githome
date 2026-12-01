import { readFileSync } from 'node:fs';

const upload = '/uploads/0123456789abcdef0123456789abcdef/comment-video.webm';
export const videoAttachmentBody = `![comment-video](${upload})`;
export const videoAttachmentHtml = `<video controls width="160" height="90"><source src="/-/project/1${upload}" type="video/webm"></video>`;
export const videoAttachmentApiPath = '/git-proxy/gitlab.mock/api/v4/projects/1' + upload;
export const videoAttachmentBytes = readFileSync(new URL('./fixtures/comment-video.webm', import.meta.url));

export async function checkVideoAttachment({ page, base, check }) {
  await page.goto(base + '/repository/1/merge-requests/160', { waitUntil: 'domcontentloaded' });
  const discussion = await page.waitForSelector('.mr-overview-segments button::-p-text(Обсуждение)', { timeout: 5000 });
  const [response, video] = await Promise.all([
    page.waitForResponse(response =>
      new URL(response.url()).pathname === videoAttachmentApiPath, { timeout: 8000 }),
    (async () => {
      await discussion.click();
      const video = await page.waitForSelector('.gitlab-markdown video', { visible: true, timeout: 5000 });
      await video.scrollIntoView();
      return video;
    })(),
  ]);
  check('private GitLab video loads via the authenticated uploads API', response.ok());
  await page.waitForFunction(() => {
    const video = document.querySelector('.gitlab-markdown video');
    return video?.src.startsWith('blob:') && video.readyState >= 2 && video.duration > 0;
  }, { timeout: 5000 });
  await video.evaluate(video => video.play());
  await page.waitForFunction(() =>
    document.querySelector('.gitlab-markdown video')?.currentTime > 0.15, { timeout: 5000 });
  check('a video attachment plays inside an MR discussion', true);
}
