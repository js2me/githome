package com.js2me.githome.localgit;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.lib.ObjectId;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class GitWorkingCopyTest {
    @Rule public TemporaryFolder temporary = new TemporaryFolder();

    private Git init(File folder) throws Exception {
        return Git.init().setDirectory(folder).setInitialBranch("feature").call();
    }

    private void write(File folder, String file, String contents) throws Exception {
        Files.write(new File(folder, file).toPath(), contents.getBytes(StandardCharsets.UTF_8));
    }

    private void commit(Git git, String message) throws Exception {
        git.commit().setMessage(message).setAuthor("Test", "test@example.invalid")
            .setCommitter("Test", "test@example.invalid").call();
    }

    @Test public void separatesIndexAndWorkingTreeAndReadsUntrackedFiles() throws Exception {
        File folder = temporary.newFolder().getCanonicalFile();
        try (Git git = init(folder)) {
            write(folder, ".gitignore", "*.ignore\n");
            write(folder, "code.ts", "base\n");
            git.add().addFilepattern(".").call();
            commit(git, "base");
            write(folder, "code.ts", "index\n");
            git.add().addFilepattern("code.ts").call();
            write(folder, "code.ts", "working\n");
            write(folder, "untracked.txt", "new content");
            write(folder, "hidden.ignore", "omitted");
            Files.write(new File(folder, "binary.bin").toPath(), new byte[] {0, 1});
        }
        try (GitWorkingCopy copy = new GitWorkingCopy(folder)) {
            var staged = new GitWorkingCopy.Change("staged", "code.ts", null, "modified");
            var unstaged = new GitWorkingCopy.Change("unstaged", "code.ts", null, "modified");
            var untracked = new GitWorkingCopy.Change("unstaged", "untracked.txt", null, "untracked");
            assertEquals(List.of(staged, unstaged,
                new GitWorkingCopy.Change("unstaged", "binary.bin", null, "untracked"), untracked), copy.changes());
            assertTrue(copy.diff(staged).text().contains("-base\n+index"));
            assertTrue(copy.diff(unstaged).text().contains("-index\n+working"));
            assertEquals("@@ -0,0 +1,1 @@\n+new content\n\\ No newline at end of file\n",
                copy.diff(untracked).text());
            assertEquals("binary", copy.read("binary.bin").kind());
            assertEquals("working\n", copy.read("code.ts").text());
            assertEquals("unavailable", copy.read("hidden.ignore").kind());
            assertFalse(copy.files().contains("hidden.ignore"));
            assertEquals(List.of(".gitignore", "binary.bin", "code.ts", "untracked.txt"), copy.files());
        }
    }

    @Test public void inspectsTrackingAndDetachedHeadWithoutReturningCredentials() throws Exception {
        File folder = temporary.newFolder().getCanonicalFile();
        try (Git git = init(folder)) {
            write(folder, "README.md", "hello");
            git.add().addFilepattern(".").call();
            commit(git, "hello");
            var config = git.getRepository().getConfig();
            config.setString("remote", "origin", "url", "https://user:token@gitlab.example:8443/git/team/repo.git");
            config.setString("branch", "feature", "remote", "origin");
            config.setString("branch", "feature", "merge", "refs/heads/mr/feature");
            config.save();
        }
        try (GitWorkingCopy copy = new GitWorkingCopy(folder)) {
            var checkout = copy.inspect();
            assertEquals("feature", checkout.branch());
            assertEquals(new GitWorkingCopy.Tracking("origin", "mr/feature"), checkout.tracking());
            assertEquals(List.of(new GitWorkingCopy.Remote("origin", "gitlab.example",
                "https://gitlab.example:8443", "git/team/repo")), checkout.remotes());
            assertTrue(copy.changes().isEmpty());
            try (Git git = Git.open(folder)) {
                git.checkout().setName(ObjectId.fromString(checkout.head()).name()).call();
            }
            assertEquals(null, copy.inspect().branch());
        }
    }

    @Test public void resolvesHttpsCloneDestinationAndKeepsMrSeparate() throws Exception {
        var main = CloneTarget.resolve("https://gitlab.example:8443/gitlab/", "team/repo", 10, null, null);
        var mr = CloneTarget.resolve("https://gitlab.example:8443/gitlab/", "team/repo", 10, 42, "feature/ui");
        assertEquals("https://gitlab.example:8443/gitlab/team/repo.git", main.url().toString());
        assertEquals("feature/ui", mr.branch());
        assertNotEquals(main.destination(), mr.destination());
        assertEquals("repo-mr-10-42", mr.destination().get(mr.destination().size() - 1));
        assertEquals("cloneHttps", assertThrows(GitFailure.class, () ->
            CloneTarget.resolve("http://gitlab.example", "team/repo", 10, null, null)).code);
        assertEquals("cloneFailed", assertThrows(GitFailure.class, () ->
            CloneTarget.resolve("https://gitlab.example", "../repo", 10, null, null)).code);
    }
}
