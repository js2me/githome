import { describe, expect, it } from "vitest";
import { isSupportedGitlabLink, readExplicitGitHomeLink, readGitHomeLink, readOpenMergeRequestArgument } from "./arguments";

const url = "https://gitlab.example.com/team/project/-/merge_requests/42/diffs?view=parallel#note_1";

describe("--open-mr", () => {
  it("accepts both flag syntaxes without changing the link", () => {
    expect(readOpenMergeRequestArgument(["--open-mr", url])).toBe(url);
    expect(readOpenMergeRequestArgument(["--flag", `--open-mr=${url}`])).toBe(url);
  });

  it("distinguishes normal launches from invalid explicit requests", () => {
    expect(readOpenMergeRequestArgument([url])).toBeUndefined();
    expect(readOpenMergeRequestArgument(["--open-mr"])).toBe("");
    expect(readOpenMergeRequestArgument(["--open-mr", url.replace("merge_requests", "issues")])).toBe("");
    expect(readOpenMergeRequestArgument(["--open-mr=file:///example"])).toBe("");
  });
});

describe("githome://", () => {
  const encoded = encodeURIComponent(url);

  it("opens an MR from the OS without changing its URL", () => {
    const link = `githome://open-mr?url=${encoded}`;
    expect(readGitHomeLink(link)).toBe(url);
    expect(readExplicitGitHomeLink(["--flag", link])).toBe(url);
  });

  it("preserves the complete raw URL from a Chrome redirect", () => {
    const mr = `${url.replace("#", "&other=%2B#")}`;
    const link = `githome://open-mr?raw=${mr}`;
    expect(readGitHomeLink(link)).toBe(mr);
    expect(readExplicitGitHomeLink([link])).toBe(mr);
    expect(readGitHomeLink("githome://open-mr?raw=githome://open-mr")).toBe("");
    expect(readGitHomeLink(`githome://open-mr?raw=${mr.replace("https:", "http:")}`)).toBe("");
  });

  it("accepts the project MR list from Chrome in either mode", () => {
    const list = "https://gitlab.example.com/team/sub/project/-/merge_requests/?state=opened&assignee_username%5B%5D=alice";
    expect(readGitHomeLink(`githome://open-mr?raw=${list}`)).toBe(list);
    expect(readGitHomeLink(`githome://open-mr?url=${encodeURIComponent(list)}`)).toBe(list);
    expect(isSupportedGitlabLink(list)).toBe(true);
    expect(readGitHomeLink(`githome://open-mr?raw=${list.replace("team/sub/project", "groups/team")}`)).toBe("");
    expect(readGitHomeLink(`githome://open-mr?raw=${list.replace("/?state", "/new?state")}`)).toBe("");
  });

  it("accepts a pipeline through Chrome and the manual opening page", () => {
    const pipeline = "https://gitlab.example.com/group/nested/project/-/pipelines/987?ref=main#jobs";
    expect(readGitHomeLink(`githome://open-pipeline?raw=${pipeline}`)).toBe(pipeline);
    expect(readGitHomeLink(`githome://open-pipeline?url=${encodeURIComponent(pipeline)}`)).toBe(pipeline);
    expect(readGitHomeLink(`githome://open-mr?raw=${pipeline}`)).toBe("");
    expect(readGitHomeLink(`githome://open-pipeline?raw=${url}`)).toBe("");
  });

  it("accepts the project pipelines list from Chrome in either mode", () => {
    const list = "https://gitlab.corp.mail.ru/oneui/frontend/observability/-/pipelines";
    for (const link of [list, list + "/?ref=main&status=running"]) {
      expect(readGitHomeLink(`githome://open-pipeline?raw=${link}`)).toBe(link);
      expect(readGitHomeLink(`githome://open-pipeline?url=${encodeURIComponent(link)}`)).toBe(link);
      expect(isSupportedGitlabLink(link)).toBe(true);
    }
    for (const invalid of [list + "/new", list.replace("oneui/frontend/", "")]) {
      expect(readGitHomeLink(`githome://open-pipeline?raw=${invalid}`)).toBe("");
    }
  });

  it("accepts commit links from Chrome and the system HTTPS handler", () => {
    const commit = "https://gitlab.example.com/group/nested/project/-/commit/6cbd28c87b097daaf3653f776d7ffe77d4a8628a?ref=main#diff";
    expect(readGitHomeLink("githome://open-commit?raw=" + commit)).toBe(commit);
    expect(readGitHomeLink("githome://open-commit?url=" + encodeURIComponent(commit))).toBe(commit);
    expect(isSupportedGitlabLink(commit)).toBe(true);
    for (const invalid of [
      commit.replace(/\/commit\/[^?]+/, "/commit/main"),
      commit.replace("/commit/", "/commits/"),
      commit.replace(/\/commit\/[^?]+/, "/commit/" + "a".repeat(65)),
      commit.replace("group/nested/project", "group"),
      commit.replace("://", "://user@"),
      url,
    ]) {
      expect(readGitHomeLink("githome://open-commit?raw=" + invalid)).toBe("");
    }
  });

  it("preserves environment history links from Chrome", () => {
    const environment = "https://gitlab.example.com/team/tools/project/-/environments/462497?tab=deployment-history";
    expect(readGitHomeLink(`githome://open-environment?raw=${environment}`)).toBe(environment);
    expect(readGitHomeLink(`githome://open-environment?url=${encodeURIComponent(environment)}`)).toBe(environment);
    expect(readGitHomeLink(`githome://open-environment?raw=${url}`)).toBe("");
  });

  it("opens a nested project homepage without confusing it with a merge request or pipeline", () => {
    const project = "https://gitlab.example.com/platform/tools/example-sdk/?view=overview#readme";
    const incoming = `githome://open-project?url=${encodeURIComponent(project)}`;
    expect(readGitHomeLink(incoming)).toBe(project);
    expect(readExplicitGitHomeLink([incoming])).toBe(project);
    for (const invalid of [
      "https://gitlab.example.com/owner",
      "https://gitlab.example.com/owner/project/-/tree/main",
      "https://gitlab.example.com/owner/project/merge_requests/42",
      url,
    ]) {
      expect(readGitHomeLink(`githome://open-project?url=${encodeURIComponent(invalid)}`)).toBe("");
    }
  });

  it("does not accept arbitrary actions, non-MR URLs, or multiple payloads", () => {
    expect(readGitHomeLink(url)).toBeUndefined();
    for (const link of [
      `githome://shell?url=${encoded}`,
      "githome://open-mr?url=file%3A%2F%2F%2Fetc%2Fhosts",
      `githome://open-mr?url=${encoded}&url=${encoded}`,
      `githome://open-mr:444?url=${encoded}`,
    ]) {
      expect(readGitHomeLink(link)).toBe("");
    }
  });

  it("accepts nested blob links and preserves their ref and fragment", () => {
    const blob = "https://gitlab.example.com/team/tools/project/-/blob/draft/vk-one-shell/src/local-mf-apps.ts?ref_type=heads#L42";
    expect(readGitHomeLink(`githome://open-file?raw=${blob}`)).toBe(blob);
    expect(readGitHomeLink(`githome://open-file?url=${encodeURIComponent(blob)}`)).toBe(blob);
    expect(readGitHomeLink(`githome://open-file?raw=${blob.replace("/blob/", "/tree/")}`)).toBe("");
    expect(readGitHomeLink(`githome://open-file?raw=${url}`)).toBe("");
  });
});
