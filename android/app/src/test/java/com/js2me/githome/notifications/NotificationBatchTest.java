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
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "/projects/42/pipelines"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "https://another.example/user"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "/projects/4/pipelines/../tokens"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint(URL, 4, "/projects/4/jobs/12/play"));
        assertThrows(IOException.class, () -> GitLabRead.endpoint("https://user:pass@git.example", 4, "/user"));
        var read = new GitLabRead();
        read.cancel();
        assertThrows(InterruptedException.class, () -> read.read(URL, "a", 4, "/user"));
    }
}
