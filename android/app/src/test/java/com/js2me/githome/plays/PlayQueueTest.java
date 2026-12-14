package com.js2me.githome.plays;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

public class PlayQueueTest {
    private static final PlayQueue.Scope SCOPE = new PlayQueue.Scope("first", "https://example.test/gitlab", 1, "org/repo", 2);
    private static final PlayQueue.Key KEY = new PlayQueue.Key(SCOPE, 5_400_000_003L);
    private static final Runnable START = () -> {};
    private static final String PLAY = SCOPE.gitlabUrl() + "/api/v4/projects/1/jobs/" + KEY.jobId() + "/play";

    private static class Store implements PlayQueue.Store {
        String saved = "[]";

        @Override public JSONArray read() throws JSONException { return new JSONArray(saved); }
        @Override public void write(JSONArray items) throws IOException { saved = items.toString(); }
    }

    private final Store store = new Store();

    private static JSONObject job(String status) throws JSONException {
        return new JSONObject().put("id", "gid://gitlab/Ci::Build/" + KEY.jobId()).put("kind", "BUILD")
            .put("status", status).put("detailedStatus", new JSONObject().put("action",
                new JSONObject().put("method", "POST").put("path", "/jobs/" + KEY.jobId() + "/play")));
    }

    private static JSONObject page(JSONObject node, boolean more) throws JSONException {
        JSONObject jobs = new JSONObject().put("nodes", new JSONArray().put(node))
            .put("pageInfo", new JSONObject().put("hasNextPage", more).put("endCursor", "next"));
        return new JSONObject().put("data", new JSONObject().put("project",
            new JSONObject().put("pipeline", new JSONObject().put("jobs", jobs))));
    }

    private static class FakeGitLab extends GitLabPlay {
        final List<String> requests = new ArrayList<>();
        JSONObject job;
        FakeGitLab() throws JSONException { job = job("CREATED"); }
        boolean failPlay;
        boolean failRead;

        @Override JSONObject post(String url, String token, JSONObject body) throws IOException, Failure, JSONException {
            assertEquals("secret", token);
            if (body != null) {
                assertEquals(SCOPE.gitlabUrl() + "/api/graphql", url);
                assertTrue(body.getString("query").contains("whenExecuted: [\"manual\"], retried: false"));
                var variables = body.getJSONObject("variables");
                assertEquals(SCOPE.projectPath(), variables.getString("path"));
                assertEquals("gid://gitlab/Ci::Pipeline/2", variables.getString("id"));
                if (!variables.has("after")) {
                    requests.add("lookup");
                    if (failRead) throw new IOException("offline");
                    return page(job("MANUAL").put("id", "gid://gitlab/Ci::Build/4"), true);
                }
                assertEquals("next", variables.getString("after"));
                return page(job, false);
            }
            assertEquals(PLAY, url);
            requests.add("play");
            if (failPlay) throw new IOException("HTTP 502");
            return null;
        }
    }

    @Test public void restoresPendingJobsAndPlaysOnlyTheSelectedAttemptOnce() throws Exception {
        FakeGitLab gitlab = new FakeGitLab();
        var queue = new PlayQueue(store, gitlab);
        queue.add(KEY, "secret", START);
        queue.add(KEY, "secret", START);
        queue.poll();
        var restored = new PlayQueue(store, gitlab);
        assertEquals(1, restored.state(SCOPE).getJSONArray("jobs").length());
        assertFalse(restored.state(SCOPE).toString().contains("secret"));
        gitlab.job = job("MANUAL");
        restored.poll();
        restored.poll();
        assertEquals(List.of("lookup", "lookup", "play"), gitlab.requests);
        assertFalse(new PlayQueue(store, gitlab).active());
    }

    @Test public void rechecksAfterOfflineReadAndUncertainPost() throws Exception {
        for (String next : List.of("MANUAL", "RUNNING")) {
            var gitlab = new FakeGitLab();
            var queue = new PlayQueue(store, gitlab);
            queue.add(KEY, "secret", START);
            gitlab.failRead = true;
            queue.poll();
            gitlab.failRead = false;
            gitlab.job = job("MANUAL");
            gitlab.failPlay = true;
            queue.poll();
            assertTrue(queue.active());
            assertFalse(queue.state(SCOPE).getJSONArray("jobs").getJSONObject(0).getBoolean("playing"));
            gitlab.failPlay = false;
            gitlab.job = job(next);
            queue.poll();
            assertFalse(queue.active());
            assertEquals(next.equals("MANUAL") ? List.of("lookup", "lookup", "play", "lookup", "play")
                : List.of("lookup", "lookup", "play", "lookup"), gitlab.requests);
        }
    }

    @Test public void neverOverridesConfirmationOrNonPlayAction() throws Exception {
        for (String status : List.of("FAILED", "CANCELED", "RUNNING", "SKIPPED")) {
            assertEquals(GitLabPlay.Status.DONE, GitLabPlay.status(job(status)));
        }
        var node = job("MANUAL");
        var action = node.getJSONObject("detailedStatus").getJSONObject("action");
        action.put("method", "GET");
        assertEquals(GitLabPlay.Status.DONE, GitLabPlay.status(node));
        action.put("method", "POST").put("path", "/jobs/3/retry").put("icon", "play");
        assertEquals(GitLabPlay.Status.DONE, GitLabPlay.status(node));
        action.put("path", "/jobs/3/play_manual.json?x=1");
        assertEquals(GitLabPlay.Status.READY, GitLabPlay.status(node));
        action.put("confirmationMessage", "Confirm production?");
        var gitlab = new FakeGitLab();
        gitlab.job = node;
        var queue = new PlayQueue(store, gitlab);
        queue.add(KEY, "secret", START);
        queue.poll();
        assertFalse(queue.active());
        assertTrue(queue.state(SCOPE).getJSONArray("errors").getString(0).contains("Confirm production?"));
        assertEquals(List.of("lookup"), gitlab.requests);
    }

    @Test public void cancellationFollowedByReaddingDoesNotReviveAnOldLookup() throws Exception {
        var gitlab = new FakeGitLab() {
            PlayQueue queue;
            @Override Status lookup(PlayQueue.Key key, String token) {
                try {
                    queue.cancel(KEY);
                    queue.add(KEY, "secret", START);
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
                return Status.READY;
            }
        };
        gitlab.queue = new PlayQueue(store, gitlab);
        gitlab.queue.add(KEY, "secret", START);
        gitlab.queue.poll();
        assertTrue(gitlab.queue.active());
        assertTrue(gitlab.requests.isEmpty());
        gitlab.queue.cancel(KEY);
        assertFalse(new PlayQueue(store, gitlab).active());
    }

    @Test public void refusesCancellationDuringPlayAndDoesNotRunConcurrentPolls() throws Exception {
        var gitlab = new FakeGitLab() {
            PlayQueue queue;
            @Override void play(PlayQueue.Key key, String token) {
                try {
                    assertTrue(queue.state(SCOPE).getJSONArray("jobs").getJSONObject(0).getBoolean("playing"));
                    assertThrows(IllegalStateException.class, () -> queue.cancel(key));
                    queue.poll();
                    requests.add("play");
                } catch (Exception e) {
                    throw new AssertionError(e);
                }
            }
        };
        gitlab.queue = new PlayQueue(store, gitlab);
        gitlab.job = job("MANUAL");
        gitlab.queue.add(KEY, "secret", START);
        gitlab.queue.poll();
        assertEquals(List.of("lookup", "play"), gitlab.requests);
    }

    @Test public void forgetsOnlyRemovedOrReplacedAccounts() throws Exception {
        var other = new PlayQueue.Scope("second", SCOPE.gitlabUrl(), 1, "org/repo", 2);
        var queue = new PlayQueue(store, new FakeGitLab());
        queue.add(KEY, "secret", START);
        assertEquals(0, queue.state(other).getJSONArray("jobs").length());
        queue.add(new PlayQueue.Key(other, KEY.jobId()), "other-token", START);
        queue.retainAccounts(Set.of("second"));
        assertFalse(store.saved.contains("secret"));
        assertEquals(1, queue.state(other).getJSONArray("jobs").length());
    }

    @Test public void schedulerRejectionRollsBackTheStoredRequest() throws Exception {
        var queue = new PlayQueue(store, new FakeGitLab());
        assertThrows(IllegalStateException.class, () -> queue.add(KEY, "secret", () -> {
            throw new IllegalStateException("Not allowed");
        }));
        assertFalse(queue.active());
        assertFalse(new PlayQueue(store, new FakeGitLab()).active());
    }

    @Test public void storageFailureNeverAcknowledgesOrRunsAnUnstoredJob() throws Exception {
        var store = new Store() {
            @Override public void write(JSONArray items) throws IOException { throw new IOException("Storage full"); }
        };
        var queue = new PlayQueue(store, new FakeGitLab());
        assertThrows(IOException.class, () -> queue.add(KEY, "secret", START));
        assertFalse(queue.active());
    }
}
