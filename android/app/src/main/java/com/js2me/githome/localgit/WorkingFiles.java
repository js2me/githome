package com.js2me.githome.localgit;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;

final class WorkingFiles {
    static final int BYTE_LIMIT = 2 * 1024 * 1024;

    record Preview(String kind, String text) {
        Preview(String kind) {
            this(kind, null);
        }
    }

    static boolean isSafePath(String path) {
        if (path == null || path.length() > 4096 || path.indexOf('\0') >= 0) return false;
        for (String part : path.split("/", -1)) {
            if (part.isEmpty() || part.equals(".") || part.equals("..") || part.equalsIgnoreCase(".git")) return false;
        }
        return true;
    }

    static Preview read(File root, String path) {
        if (!isSafePath(path)) return new Preview("unavailable");
        File file = new File(root, path);
        try {
            if (!file.equals(file.getCanonicalFile()) || !file.isFile()) return new Preview("unavailable");
            if (file.length() > BYTE_LIMIT) return new Preview("tooLarge");
            try (FileInputStream in = new FileInputStream(file);
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = in.read(buffer)) != -1) {
                    if (out.size() + count > BYTE_LIMIT) return new Preview("tooLarge");
                    out.write(buffer, 0, count);
                }
                return text(out.toByteArray());
            }
        } catch (IOException error) {
            return new Preview("unavailable");
        }
    }

    static Preview text(byte[] bytes) {
        for (byte value : bytes) if (value == 0) return new Preview("binary");
        try {
            return new Preview("text", StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString());
        } catch (CharacterCodingException invalid) {
            return new Preview("binary");
        }
    }
}
