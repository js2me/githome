package com.js2me.githome.notifications;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Persist cursors only for identical rules on the same account. A new rule starts silently. */
final class NotificationBatch {
    final JSONObject labels;
    final List<Watch> items = new ArrayList<>();

    static final class Watch {
        final String subscription;
        final String url;
        final String token;
        final long projectId;
        String snapshot = "{}";
        long retryAt;
        boolean failed;

        Watch(JSONObject item) throws JSONException {
            subscription = item.getString("subscription");
            projectId = new JSONObject(subscription).getLong("projectId");
            url = item.getString("gitlabUrl");
            token = item.getString("token");
            if (token.isEmpty() || projectId <= 0) throw new IllegalArgumentException();
        }

        boolean sameAccount(Watch other) {
            return url.equals(other.url) && token.equals(other.token);
        }

        JSONObject toJson() throws JSONException {
            return new JSONObject().put("subscription", subscription).put("gitlabUrl", url)
                .put("token", token).put("snapshot", snapshot).put("retryAt", retryAt).put("failed", failed);
        }
    }

    private NotificationBatch(JSONObject labels) {
        this.labels = labels;
    }

    static NotificationBatch restore(String data) throws JSONException {
        var config = new JSONObject(data);
        var batch = new NotificationBatch(config.getJSONObject("labels"));
        var saved = config.getJSONArray("items");
        for (int index = 0; index < saved.length(); index++) {
            var item = saved.getJSONObject(index);
            var watch = new Watch(item);
            watch.snapshot = item.getString("snapshot");
            watch.retryAt = item.optLong("retryAt");
            watch.failed = item.optBoolean("failed");
            batch.items.add(watch);
        }
        return batch;
    }

    static NotificationBatch create(JSONArray items, JSONObject labels, NotificationBatch previous) throws Exception {
        var batch = new NotificationBatch(labels);
        for (int index = 0; index < items.length(); index++) {
            var watch = new Watch(items.getJSONObject(index));
            GitLabRead.endpoint(watch.url, watch.projectId, "/user");
            if (previous != null) {
                for (var old : previous.items) {
                    if (watch.sameAccount(old) && watch.subscription.equals(old.subscription)) {
                        watch.snapshot = old.snapshot;
                        watch.retryAt = old.retryAt;
                        watch.failed = old.failed;
                        break;
                    }
                }
            }
            batch.items.add(watch);
        }
        return batch;
    }

    String save() throws JSONException {
        var data = new JSONArray();
        for (var item : items) data.put(item.toJson());
        return new JSONObject().put("labels", labels).put("items", data).toString();
    }

    void failed(Watch item, Exception error) {
        item.failed = true;
        if (error instanceof GitLabRead.Failure failure) {
            item.retryAt = failure.retryAt;
            if (failure.status == 429 || failure.status == 401) {
                for (var other : items) {
                    if (item.sameAccount(other)) other.retryAt = Math.max(other.retryAt, item.retryAt);
                }
            }
        }
    }
}
