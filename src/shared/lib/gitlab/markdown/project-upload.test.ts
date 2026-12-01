import { describe, expect, it } from 'vitest';
import { resolveMarkdownUpload } from './project-upload';

const base = 'https://gitlab.example/install';
const project = { projectId: 7, projectPath: 'group/nested/project' };
const upload =
  '/uploads/0123456789abcdef0123456789abcdef/Screen%20recording.mp4';

describe('resolveMarkdownUpload', () => {
  it('finds the authenticated API for GitLab numeric, namespaced and relative uploads', () => {
    for (const url of [
      upload,
      `/install/-/project/7${upload}`,
      `${base}/${project.projectPath}${upload}`,
      `${base}/${project.projectPath}/-${upload}`,
    ]) {
      expect(resolveMarkdownUpload(url, base, project)?.api).toBe(
        `${base}/api/v4/projects/7${upload}`,
      );
    }
    expect(resolveMarkdownUpload(upload, base, project)?.web).toBe(
      `${base}/-/project/7${upload}`,
    );
  });

  it('does not use the token for external media or unrelated URLs', () => {
    for (const url of [
      `https://cdn.example${upload}`,
      `http://gitlab.example${upload}`,
      `//gitlab.example.evil${upload}`,
      `${base}/-/group/7${upload}`,
      `${base}/other/project${upload}`,
      `${upload}%2Fraw`,
    ]) {
      expect(resolveMarkdownUpload(url, base, project)).toBeUndefined();
    }
  });
});
