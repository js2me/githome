package com.js2me.githome.plays;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

class GitLabPlay {
    enum Status { WAIT, READY, DONE }

    static final class Failure extends Exception {
        Failure(String message) { super(message); }
    }

    private static final String QUERY = """
        query PipelineGraphMetadataForScheduledPlay($path: ID!, $id: CiPipelineID!, $after: String) {
          project(fullPath: $path) {
            pipeline(id: $id) {
              jobs(first: 100, after: $after, whenExecuted: ["manual"], retried: false) {
                nodes { id kind status detailedStatus { action { method path icon confirmationMessage } } }
                pageInfo { hasNextPage endCursor }
              }
            }
          }
        }
        """;
    private static final Pattern PLAY = Pattern.compile("/(?:play|play_manual)(?:\\.json)?(?:[?#].*)?$");

    Status lookup(PlayQueue.Key key, String token) throws IOException, Failure, JSONException {
        var scope = key.scope();
        var cursors = new HashSet<String>();
        var variables = new JSONObject().put("path", scope.projectPath())
            .put("id", "gid://gitlab/Ci::Pipeline/" + scope.pipelineId());
        var body = new JSONObject().put("query", QUERY).put("variables", variables);
        while (true) {
            JSONObject result = post(scope.gitlabUrl() + "/api/graphql", token, body);
            var errors = result.optJSONArray("errors");
            if (errors != null && errors.length() > 0) throw new Failure(errors.getJSONObject(0).getString("message"));
            JSONObject jobs = result.getJSONObject("data").getJSONObject("project")
                .getJSONObject("pipeline").getJSONObject("jobs");
            var nodes = jobs.getJSONArray("nodes");
            for (int i = 0; i < nodes.length(); i++) {
                var job = nodes.optJSONObject(i);
                if (job != null && ("gid://gitlab/Ci::Build/" + key.jobId()).equals(job.optString("id"))) {
                    return status(job);
                }
            }
            var page = jobs.optJSONObject("pageInfo");
            if (page == null || !page.optBoolean("hasNextPage")) return Status.DONE;
            String next = page.isNull("endCursor") ? "" : page.getString("endCursor");
            if (next.isEmpty() || !cursors.add(next)) throw new Failure("Invalid GitLab pagination");
            variables.put("after", next);
        }
    }

    // Match statusAction in the GitLab graph client. Never follow an action URL.
    static Status status(JSONObject job) throws Failure {
        if (!"BUILD".equals(job.optString("kind"))) return Status.DONE;
        if ("CREATED".equals(job.optString("status"))) return Status.WAIT;
        if (!"MANUAL".equals(job.optString("status"))) return Status.DONE;
        var detail = job.optJSONObject("detailedStatus");
        var action = detail == null ? null : detail.optJSONObject("action");
        if (action == null) return Status.DONE;
        String method = action.isNull("method") ? "" : action.optString("method");
        if (!method.isEmpty() && !"POST".equalsIgnoreCase(method)) return Status.DONE;
        String path = action.isNull("path") ? "" : action.optString("path");
        String icon = action.optString("icon");
        if (path.isEmpty() ? !("play".equals(icon) || "stop".equals(icon)) : !PLAY.matcher(path).find()) {
            return Status.DONE;
        }
        if (!action.isNull("confirmationMessage") && !action.optString("confirmationMessage").isEmpty()) {
            throw new Failure(action.optString("confirmationMessage"));
        }
        return Status.READY;
    }

    void play(PlayQueue.Key key, String token) throws IOException, Failure, JSONException {
        var scope = key.scope();
        post(scope.gitlabUrl() + "/api/v4/projects/" + scope.projectId() + "/jobs/" + key.jobId() + "/play",
            token, null);
    }

    JSONObject post(String url, String token, JSONObject body) throws IOException, Failure, JSONException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(15_000);
            connection.setReadTimeout(20_000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("PRIVATE-TOKEN", token);
            connection.setDoOutput(true);
            byte[] data = (body == null ? "{}" : body.toString()).getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(data.length);
            try (var stream = connection.getOutputStream()) {
                stream.write(data);
            }
            int code = connection.getResponseCode();
            if (code < 0 || code == 408 || code == 429 || code >= 500) throw new IOException("HTTP " + code);
            if (code < 200 || code >= 300) throw new Failure("HTTP " + code);
            if (body == null) return null;
            try (var reader = new BufferedReader(new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8))) {
                var result = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) result.append(line);
                return new JSONObject(result.toString());
            }
        } finally {
            connection.disconnect();
        }
    }
}
