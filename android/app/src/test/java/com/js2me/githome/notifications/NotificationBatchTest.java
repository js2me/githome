package com.js2me.githome.notifications;

import static org.junit.Assert.*;

import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public class NotificationBatchTest {
    private static final String URL = "https://git.example/team";

    private JSONObject watch(String token, long id) throws Exception {
        var rule = new JSONObject().put("projectId", id).put("events", new JSONArray().put("opened"));
        return new JSONObject().put("gitlabUrl", URL).put("token", token).put("subscription", rule.toString());
    }

    @Test public void retainsCursorsOnlyForTheSameProjectAndCredentials() throws Exception {
        var items = new JSONArray().put(watch("secret-1", 4)).put(watch("secret-2", 4));
        var batch = NotificationBatch.create(items, new JSONObject(), null);
        batch.items.get(0).snapshot = "{\"first\":1}";
        batch.items.get(1).snapshot = "{\"second\":2}";
        var restored = NotificationBatch.restore(batch.save());
        var updated = NotificationBatch.create(new JSONArray().put(watch("secret-2", 4))
            .put(watch("new-token", 4)).put(watch("secret-2", 5)), new JSONObject(), restored);
        assertEquals("{\"second\":2}", updated.items.get(0).snapshot);
        assertEquals("{}", updated.items.get(1).snapshot);
        assertEquals("{}", updated.items.get(2).snapshot);
        assertFalse(updated.save().contains("secret-1"));
        var empty = NotificationBatch.create(new JSONArray(), new JSONObject(), updated);
        assertFalse(empty.save().contains("secret"));
    }

    @Test public void respectsRateLimitsForOneAccountWithoutBlockingAnother() throws Exception {
        var items = new JSONArray().put(watch("a", 4)).put(watch("a", 5)).put(watch("b", 4));
        var batch = NotificationBatch.create(items, new JSONObject(), null);
        long time = GitLabRead.retryAt(429, "180", 0, 500);
        assertEquals(180500, time);
        assertEquals(300500, GitLabRead.retryAt(401, null, 0, 500));
        assertEquals(240000, GitLabRead.retryAt(429, null, 240000, 500));
        batch.failed(batch.items.get(0), new GitLabRead.Failure(429, time));
        assertEquals(time, batch.items.get(1).retryAt);
        assertEquals(0, batch.items.get(2).retryAt);
        assertTrue(NotificationBatch.restore(batch.save()).items.get(0).failed);
    }

    @Test public void restrictsReaderToTheConfiguredHostProjectAndResources() throws Exception {
        assertEquals(URL + "/api/v4/projects/4/pipelines?per_page=100",
            GitLabRead.endpoint(URL, 4, "/projects/4/pipelines?per_page=100").toString());
        var ref = "/projects/4/pipelines?ref=feature%2Fteam's-fix(1)%2B2&per_page=100";
        assertEquals(URL + "/api/v4" + ref, GitLabRead.endpoint(URL, 4, ref).toString());
        var commits = "/projects/4/repository/commits/";
        var sha = "a".repeat(40);
        var path = commits + sha + "?stats=false";
        assertEquals(URL + "/api/v4" + path, GitLabRead.endpoint(URL, 4, path).toString());
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 42, path));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, commits + "main?stats=false"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, commits + sha + "/diff"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, path + "&other=true"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "/projects/42/pipelines"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "https://another.example/user"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "/projects/4/pipelines/../tokens"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "/projects/4/jobs/12/play"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint("https://user:pass@git.example", 4, "/user"));
        var read = new GitLabRead();
        read.cancel();
        assertThrows(InterruptedException.class, () -> read.read(URL, "a", 4, "/user"));
    }

    @Test public void optionalCommitErrorsKeepTheEventAndRespectAccountBackoff() throws Exception {
        var items = new JSONArray().put(watch("a", 4)).put(watch("a", 5)).put(watch("b", 4));
        var batch = NotificationBatch.create(items, new JSONObject(), null);
        var watch = batch.items.get(0);
        var path = "/projects/4/repository/commits/" + "a".repeat(40) + "?stats=false";
        var fallback = batch.read(watch, path, url -> { throw new GitLabRead.Failure(403, 300000); });
        assertTrue(new JSONObject(fallback).getBoolean("unavailable"));
        assertEquals(0, watch.retryAt);
        batch.read(watch, path, url -> { throw new GitLabRead.Failure(429, 120000); });
        assertFalse(watch.failed);
        assertEquals(120000, watch.retryAt);
        assertEquals(120000, batch.items.get(1).retryAt);
        assertEquals(0, batch.items.get(2).retryAt);
        assertThrows(InterruptedException.class, () -> batch.read(watch, path, url -> { throw new InterruptedException(); }));
        assertThrows(IOException.class, () -> batch.read(watch, "/projects/4/pipelines", url -> { throw new IOException(); }));
    }

    @Test public void retriesOnlyFailedPostsAfterRestartAndClearsThemOnAccountChange() throws Exception {
        var items = new JSONArray().put(watch("a", 4)).put(watch("a", 5));
        var batch = NotificationBatch.create(items, new JSONObject(), null);
        var first = batch.items.get(0);
        var messages = new JSONArray().put(new JSONObject().put("title", "Newest"))
            .put(new JSONObject().put("title", "Retry")).put(new JSONObject().put("title", "Oldest"));
        first.collect(new JSONObject().put("snapshot", new JSONObject().put("time", 40)).put("messages", messages));
        var posted = new java.util.ArrayList<String>();
        first.deliver(message -> {
            if (message.getString("title").equals("Retry")) throw new IllegalStateException();
            posted.add(message.getString("title"));
        });
        assertEquals(java.util.List.of("Oldest", "Newest"), posted);
        assertTrue(batch.needsRetry());
        var saved = NotificationBatch.restore(batch.save());
        assertEquals(40, new JSONObject(saved.items.get(0).snapshot).getInt("time"));
        assertEquals(1, saved.items.get(0).pending.length());
        var rotated = NotificationBatch.create(new JSONArray().put(watch("b", 4)), new JSONObject(), saved);
        assertFalse(rotated.needsRetry());
        var same = NotificationBatch.create(items, new JSONObject(), saved);
        same.items.get(0).deliver(message -> posted.add(message.getString("title")));
        assertEquals(java.util.List.of("Oldest", "Newest", "Retry"), posted);
        assertFalse(same.needsRetry());
        assertFalse(same.save().contains("Retry"));
        same.failed(same.items.get(0), new GitLabRead.Failure(403, 300000));
        assertFalse(same.needsRetry());
        same.failed(same.items.get(1), new IOException());
        assertTrue(same.needsRetry());
    }

    @Test public void removesUndatedApprovalsFromLegacyQueueOnlyInEventPrefix() throws Exception {
        var labels = new JSONObject().put("approved", "Одобрение");
        var batch = NotificationBatch.create(new JSONArray().put(watch("a", 4)), labels, null);
        var pending = batch.items.get(0).pending;
        var target = new JSONObject().put("iid", 1);
        pending.put(new JSONObject().put("target", target).put("body", "Одобрение · MR"));
        pending.put(new JSONObject().put("target", target).put("body", "Одобрение, Ответ · Одобрение · MR"));
        var restored = NotificationBatch.restore(batch.save()).items.get(0).pending;
        assertEquals(1, restored.length());
        assertEquals("Ответ · Одобрение · MR", restored.getJSONObject(0).getString("body"));
    }

    @Test public void expiresOnlyApprovalOnRetryAfterRestart() throws Exception {
        var batch = NotificationBatch.create(new JSONArray().put(watch("a", 4)), new JSONObject(), null);
        var pending = batch.items.get(0).pending;
        pending.put(new JSONObject().put("body", "Approval").put("approvalExpiresAt", 1));
        pending.put(new JSONObject().put("body", "Approval, Comment · MR")
            .put("approvalExpiresAt", 1).put("bodyWithoutApproval", "Comment · MR"));
        pending.put(new JSONObject().put("body", "Fresh approval").put("approvalExpiresAt", Long.MAX_VALUE));
        var restored = NotificationBatch.restore(batch.save());
        var posted = new java.util.ArrayList<String>();
        restored.items.get(0).deliver(message -> posted.add(message.getString("body")));
        assertEquals(java.util.List.of("Fresh approval", "Comment · MR"), posted);
        assertFalse(restored.needsRetry());
    }

    @Test public void updatesOnlyTheSamePipelineOrJobInTheSameAccount() throws Exception {
        var target = new JSONObject().put("projectId", 42).put("connectionId", "alice")
            .put("revision", "v2").put("pipelineId", 15);
        int pipeline = NotificationChannels.eventId(target);
        assertEquals(pipeline, NotificationChannels.eventId(new JSONObject(target.toString())));
        int job = NotificationChannels.eventId(target.put("jobId", 500));
        assertNotEquals(pipeline, job);
        assertNotEquals(job, NotificationChannels.eventId(target.put("jobId", 501)));
        target.remove("jobId");
        assertNotEquals(pipeline, NotificationChannels.eventId(target.put("connectionId", "bob")));
        target.put("connectionId", "alice");
        assertNotEquals(pipeline, NotificationChannels.eventId(target.put("pipelineId", 16)));
    }
}
