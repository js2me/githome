package com.js2me.githome.notifications;

import static org.junit.Assert.*;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import org.json.JSONObject;
import org.junit.Test;

public class NotificationReaderTest {
    private static final String SETTINGS = """
        {"connectionId":"alice","revision":"v2","projectId":42,"path":"team/service","scope":"reviewer",
         "events":["opened","approved","comment","reply","commits"],
         "rules":[{"source":"branch","ref":"main","job":"","events":["changed"]},
                  {"source":"all","job":"deploy","events":["finished"]}]}
        """;
    private static final String LABELS = """
        {"comment":"Комментарий","reply":"Ответ","approved":"Одобрено","success":"Готово","failed":"Ошибка"}
        """;
    private static final String URL = "https://git.example/scm";
    private static final long TIME = 1767225600000L; // 2026-01-01T00:00Z

    private NotificationReader reader() throws Exception {
        try (var script = getClass().getResourceAsStream("/notifications.js")) {
            assertNotNull(script);
            return new NotificationReader(new String(script.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private String page(String value, long time) {
        return "{\"data\":" + value + ",\"time\":" + time + "}";
    }

    private String response(String path, boolean baseline) throws Exception {
        GitLabRead.endpoint(URL, 42, path);
        long time = baseline ? TIME : TIME + 60000;
        String status = baseline ? "running" : "success";
        if (path.equals("/user")) return page("{\"id\":7}", time);
        if (path.startsWith("/projects/42/merge_requests?")) {
            return page("""
                [{"id":55,"iid":9,"state":"opened","reviewers":[{"id":7}],"title":"Update",
                 "updated_at":"2026-01-01T00:00:%s.000Z"}]
                """.formatted(baseline ? "00" : "30"), time);
        }
        if (path.startsWith("/projects/42/merge_requests/9/discussions?")) {
            return page("""
                [{"id":"thread","notes":[
                   {"id":11,"author":{"id":5},"body":"Question","created_at":"2026-01-01T00:00:05.000Z"},
                   {"id":12,"author":{"id":5},"body":"Follow-up","created_at":"2026-01-01T00:00:15.000Z"}]},
                 {"id":"approval","notes":[
                   {"id":14,"system":true,"body":"approved this merge request","created_at":"2026-01-01T00:00:23.000Z"}]}]
                """, time);
        }
        if (path.startsWith("/projects/42/pipelines?")) {
            return page("[{\"id\":15,\"ref\":\"main\",\"status\":\"" + status + "\"}]", time);
        }
        if (path.equals("/projects/42/pipelines/15")) return page("{\"id\":15,\"tag\":false}", time);
        if (path.startsWith("/projects/42/pipelines/15/jobs?")) {
            return page("[{\"id\":54,\"name\":\"deploy\",\"status\":\"" + status + "\"}]", time);
        }
        throw new AssertionError("unexpected path " + path);
    }

    @Test public void packagedReaderBaselinesAndDeliversTheSameChangesAfterRestart() throws Exception {
        var urls = new ArrayList<String>();
        String previous;
        try (var script = reader()) {
            var initial = new JSONObject(script.poll(SETTINGS, "{}", LABELS, path -> {
                urls.add(path);
                return response(path, true);
            }));
            assertEquals(0, initial.getJSONArray("messages").length());
            assertEquals(5, urls.size());
            previous = initial.getJSONObject("snapshot").toString();
        }

        urls.clear();
        try (var script = reader()) {
            var next = new JSONObject(script.poll(SETTINGS, previous, LABELS, path -> {
                urls.add(path);
                return response(path, false);
            }));
            assertEquals(4, urls.size());
            assertTrue(urls.get(0).contains("updated_after=2025-12-31T23%3A59%3A58.000Z"));
            var messages = next.getJSONArray("messages");
            assertEquals(3, messages.length());
            assertEquals("Одобрено, Комментарий, Ответ · Update", messages.getJSONObject(0).getString("body"));
            assertEquals(9, messages.getJSONObject(0).getJSONObject("target").getLong("iid"));
            assertEquals("Готово · main", messages.getJSONObject(1).getString("body"));
            var job = messages.getJSONObject(2);
            assertEquals("Готово · deploy · main", job.getString("body"));
            assertEquals("alice", job.getJSONObject("target").getString("connectionId"));
            assertEquals("v2", job.getJSONObject("target").getString("revision"));
            assertEquals(15, job.getJSONObject("target").getLong("pipelineId"));
            assertEquals(54, job.getJSONObject("target").getLong("jobId"));
            var repeat = new JSONObject(script.poll(SETTINGS, next.getJSONObject("snapshot").toString(),
                LABELS, path -> response(path, false)));
            assertEquals(0, repeat.getJSONArray("messages").length());
        }
    }

    @Test public void canceledPassDoesNotReadAnything() throws Exception {
        try (var script = reader()) {
            Thread.currentThread().interrupt();
            try {
                assertThrows(InterruptedException.class, () -> script.poll(SETTINGS, "{}", LABELS, path -> {
                    throw new AssertionError("Unexpected network request");
                }));
            } finally {
                Thread.interrupted();
            }
        }
    }
}
