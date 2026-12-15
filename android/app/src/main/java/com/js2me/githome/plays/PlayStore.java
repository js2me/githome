package com.js2me.githome.plays;

import android.content.Context;
import com.js2me.githome.storage.EncryptedFile;
import org.json.JSONArray;

final class PlayStore implements PlayQueue.Store {
    private static PlayQueue queue;
    private final EncryptedFile file;

    static synchronized PlayQueue get(Context context) throws Exception {
        if (queue == null) queue = new PlayQueue(new PlayStore(context), new GitLabPlay());
        return queue;
    }

    private PlayStore(Context context) {
        file = new EncryptedFile(context, "scheduled-plays");
    }

    @Override public JSONArray read() throws Exception {
        String data = file.read();
        return data == null ? new JSONArray() : new JSONArray(data);
    }

    @Override public void write(JSONArray items) throws Exception {
        if (items.length() == 0) file.delete();
        else file.write(items.toString());
    }
}
