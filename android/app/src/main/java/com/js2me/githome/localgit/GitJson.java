package com.js2me.githome.localgit;

import com.getcapacitor.JSObject;
import java.util.List;
import java.util.Objects;
import org.json.JSONArray;
import org.json.JSONObject;

final class GitJson {
    static JSObject entry(CopyStore.Entry entry) {
        return new JSObject()
            .put("id", entry.id()).put("path", entry.path())
            .put("connectionId", entry.scope().connectionId()).put("projectId", entry.scope().projectId());
    }

    static JSObject checkout(CopyStore.Entry entry, GitWorkingCopy.Checkout copy) {
        JSObject tracking = copy.tracking() == null ? null
            : new JSObject().put("remote", copy.tracking().remote()).put("branch", copy.tracking().branch());
        JSONArray remotes = new JSONArray();
        for (GitWorkingCopy.Remote remote : copy.remotes()) {
            remotes.put(new JSObject()
                .put("name", remote.name()).put("transport", "web")
                .put("host", remote.host()).put("origin", remote.origin()).put("path", remote.path()));
        }
        return new JSObject()
            .put("entry", entry(entry)).put("branch", nullable(copy.branch())).put("head", nullable(copy.head()))
            .put("tracking", nullable(tracking)).put("remotes", remotes);
    }

    static boolean matchesCheckout(JSObject expected, JSObject actual) {
        if (expected == null || expected.optJSONObject("entry") == null
            || !expected.optJSONObject("entry").optString("id").equals(actual.optJSONObject("entry").optString("id"))) {
            return false;
        }
        for (String key : List.of("branch", "head", "tracking", "remotes")) {
            if (!Objects.equals(String.valueOf(expected.opt(key)), String.valueOf(actual.opt(key)))) return false;
        }
        return true;
    }

    static JSONArray changes(List<GitWorkingCopy.Change> changes) {
        JSONArray result = new JSONArray();
        for (GitWorkingCopy.Change change : changes) {
            JSObject json = new JSObject().put("group", change.group()).put("path", change.path()).put("status", change.status());
            if (change.oldPath() != null) json.put("oldPath", change.oldPath());
            result.put(json);
        }
        return result;
    }

    static JSObject preview(WorkingFiles.Preview preview) {
        JSObject result = new JSObject().put("kind", preview.kind());
        if (preview.text() != null) result.put("text", preview.text());
        return result;
    }

    static Object nullable(Object value) {
        return value == null ? JSONObject.NULL : value;
    }
}
