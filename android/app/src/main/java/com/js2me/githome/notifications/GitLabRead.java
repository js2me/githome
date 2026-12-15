package com.js2me.githome.notifications;

import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import org.json.JSONObject;

/** One cancelable, read-only pass. Neither credentials nor absolute URLs enter the JS reader. */
final class GitLabRead {
    private static final Pattern RESOURCE = Pattern.compile(
        "/(?:merge_requests(?:/[1-9][0-9]*/discussions)?|pipelines(?:/[1-9][0-9]*(?:/jobs)?)?)(?:\\?[a-zA-Z0-9_=&%.:!()'~*-]+)?" +
        "|/repository/commits/(?:[a-fA-F0-9]{40}|[a-fA-F0-9]{64})\\?stats=false"
    );
    private volatile boolean canceled;
    private volatile HttpURLConnection current;

    static final class Failure extends IOException {
        final int status;
        final long retryAt;

        Failure(int status, long retryAt) {
            this.status = status;
            this.retryAt = retryAt;
        }
    }

    void cancel() {
        canceled = true;
        var connection = current;
        if (connection != null) connection.disconnect();
    }

    void check() throws InterruptedException {
        if (canceled || Thread.currentThread().isInterrupted()) throw new InterruptedException();
    }

    static URL endpoint(String base, long projectId, String path) throws IOException {
        var url = new URL(base);
        String prefix = "/projects/" + projectId;
        if (projectId <= 0 || url.getHost().isEmpty() || url.getUserInfo() != null ||
            url.getRef() != null || url.getQuery() != null ||
            !("https".equals(url.getProtocol()) || "http".equals(url.getProtocol())) ||
            !("/user".equals(path) || (path.startsWith(prefix) &&
                RESOURCE.matcher(path.substring(prefix.length())).matches()))) {
            throw new IOException("Invalid GitLab resource");
        }
        return new URL(base + "/api/v4" + path);
    }

    static long retryAt(int status, String retryAfter, long date, long now) {
        if (status == 429) {
            try {
                long seconds = Long.parseLong(retryAfter);
                return now + 1000 * Math.min(86400, Math.max(60, seconds));
            } catch (NumberFormatException invalid) {
                return Math.max(now + 60000, date);
            }
        }
        return status == 401 || status == 403 || status == 404 ? now + 300000 : 0;
    }

    String read(String base, String token, long projectId, String path) throws Exception {
        check();
        boolean commit = path.contains("/repository/commits/");
        var connection = (HttpURLConnection) endpoint(base, projectId, path).openConnection();
        current = connection;
        try {
            check();
            connection.setConnectTimeout(commit ? 4_000 : 15_000);
            connection.setReadTimeout(commit ? 4_000 : 20_000);
            connection.setUseCaches(false);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("PRIVATE-TOKEN", token);
            connection.setRequestProperty("Accept", "application/json");
            int status = connection.getResponseCode();
            if (status == 404 && (commit || path.contains("/pipelines/") || path.contains("/merge_requests/")))
                return "{\"data\":null,\"missing\":true}";
            if (status != 200) throw new Failure(status, retryAt(status, connection.getHeaderField("Retry-After"),
                connection.getHeaderFieldDate("Retry-After", 0), System.currentTimeMillis()));

            var page = new JSONObject();
            String next = connection.getHeaderField("X-Next-Page");
            String link = connection.getHeaderField("Link");
            if (next != null) page.put("next", !next.isEmpty());
            else if (link != null) page.put("next", link.contains("rel=\"next\""));
            long date = connection.getDate();
            page.put("time", date > 0 ? date : System.currentTimeMillis());

            var data = new StringBuilder();
            try (var stream = new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8)) {
                var buffer = new char[8192];
                int count;
                while ((count = stream.read(buffer)) != -1) {
                    check();
                    data.append(buffer, 0, count);
                }
            }
            // Discard malformed optional metadata before it can interrupt the reader.
            if (commit) return page.put("data", new JSONObject(data.toString())).toString();
            // Pass through the raw JSON once. JSON.parse in the reader validates the body.
            String metadata = page.toString();
            return metadata.substring(0, metadata.length() - 1) + ",\"data\":" + data + "}";
        } finally {
            current = null;
            connection.disconnect();
        }
    }
}
