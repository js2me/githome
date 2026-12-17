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
            assertEquals("Комментарий, Ответ · Update", messages.getJSONObject(0).getString("bodyWithoutApproval"));
            assertTrue(messages.getJSONObject(0).getLong("approvalExpiresAt") > System.currentTimeMillis());
            assertEquals(9, messages.getJSONObject(0).getJSONObject("target").getLong("iid"));
            assertEquals("Готово · service · main", messages.getJSONObject(1).getString("title"));
            assertEquals("team/service #15", messages.getJSONObject(1).getString("body"));
            var job = messages.getJSONObject(2);
            assertEquals("Готово · deploy · service · main", job.getString("title"));
            assertEquals("team/service #15", job.getString("body"));
            assertEquals("alice", job.getJSONObject("target").getString("connectionId"));
            assertEquals("v2", job.getJSONObject("target").getString("revision"));
            assertEquals(15, job.getJSONObject("target").getLong("pipelineId"));
            assertEquals(54, job.getJSONObject("target").getLong("jobId"));
            var repeat = new JSONObject(script.poll(SETTINGS, next.getJSONObject("snapshot").toString(),
                LABELS, path -> response(path, false)));
            assertEquals(0, repeat.getJSONArray("messages").length());
        }
    }

    @Test public void packagedReaderFiltersTagsPerProjectAndSkipsSameNameBranches() throws Exception {
        String all = """
            {"source":"allTags","ref":"","job":"","events":["started"]}
            """;
        String selected = """
            {"source":"tagPattern","ref":"v*.*-prod","job":"","events":["started"]},
            {"source":"tag","ref":"stable","job":"","events":["started"]}
            """;
        String runs = """
            [{"id":11,"ref":"v1.0-prod","status":"running"},
             {"id":12,"ref":"V1.0-prod","status":"running","tag":true},
             {"id":13,"ref":"stable","status":"running","tag":true},
             {"id":14,"ref":"v1.0-prod","status":"running"},
             {"id":15,"ref":"stable","status":"running","source":"merge_request_event"}]
            """;
        try (var script = reader()) {
            for (int project : new int[]{42, 43}) {
                String settings = """
                    {"connectionId":"alice","revision":"v2","projectId":%d,"path":"team/app",
                     "events":[],"rules":[%s]}
                    """.formatted(project, project == 42 ? all : selected);
                String base = "/projects/" + project + "/pipelines";
                var first = new JSONObject(script.poll(settings, "{}", LABELS, path -> page("[]", TIME)));
                NotificationReader.Transport transport = path -> {
                    GitLabRead.endpoint(URL, project, path);
                    if (path.startsWith(base + "?")) {
                        assertFalse(path.contains("ref="));
                        return page(runs, TIME + 60000);
                    }
                    if (path.equals(base + "/11")) return page("{\"id\":11,\"tag\":true}", TIME + 60000);
                    if (path.equals(base + "/14")) return page("{\"id\":14,\"tag\":false}", TIME + 60000);
                    throw new AssertionError("Unexpected path " + path);
                };
                var next = new JSONObject(script.poll(settings, first.getJSONObject("snapshot").toString(), LABELS, transport));
                var messages = next.getJSONArray("messages");
                int[] expected = project == 42 ? new int[]{11, 12, 13} : new int[]{11, 13};
                assertEquals(expected.length, messages.length());
                for (int i = 0; i < expected.length; i++) {
                    var target = messages.getJSONObject(i).getJSONObject("target");
                    assertEquals(project, target.getInt("projectId"));
                    assertEquals(expected[i], target.getInt("pipelineId"));
                }
                var repeat = new JSONObject(script.poll(settings, next.getJSONObject("snapshot").toString(), LABELS, transport));
                assertEquals(0, repeat.getJSONArray("messages").length());
            }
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

    @Test public void packagedReaderCatchesAnEntireMrPipelineBetweenAndroidJobs() throws Exception {
        String settings = """
            {"connectionId":"alice","revision":"v2","projectId":42,"path":"group/tools/portal",
             "events":[],"rules":[{"source":"mr","job":"","events":["changed"]}]}
            """;
        String sha = "a".repeat(40);
        String runs = """
            [{"id":10000001,"ref":"refs/merge-requests/1234/head","status":"success","sha":"%s",
              "created_at":"2026-01-01T03:01:30.100+03:00","updated_at":"2026-01-01T03:03:41.000+03:00"}]
            """.formatted(sha);
        try (var script = reader()) {
            var first = new JSONObject(script.poll(settings, "{}", LABELS, path -> page("[]", TIME)));
            var urls = new ArrayList<String>();
            NotificationReader.Transport transport = path -> {
                GitLabRead.endpoint(URL, 42, path);
                urls.add(path);
                if (path.startsWith("/projects/42/pipelines?")) return page(runs, TIME + 900000);
                assertEquals("/projects/42/repository/commits/" + sha + "?stats=false", path);
                return page("{\"message\":\"Исправить поиск\\n\\nОписание\"}", TIME + 900000);
            };
            var next = new JSONObject(script.poll(settings, first.getJSONObject("snapshot").toString(), LABELS, transport));
            var messages = next.getJSONArray("messages");
            assertEquals(1, messages.length());
            var message = messages.getJSONObject(0);
            assertEquals("Готово · portal !1234", message.getString("title"));
            assertEquals("Исправить поиск\ngroup/tools/portal #10000001", message.getString("body"));
            assertEquals(10000001, message.getJSONObject("target").getLong("pipelineId"));
            assertFalse(message.getJSONObject("target").has("iid"));
            var repeat = new JSONObject(script.poll(settings, next.getJSONObject("snapshot").toString(), LABELS, transport));
            assertEquals(0, repeat.getJSONArray("messages").length());
            assertEquals(3, urls.size());
        }
    }
}
