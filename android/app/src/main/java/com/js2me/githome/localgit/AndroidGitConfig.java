package com.js2me.githome.localgit;

import java.io.File;
import org.eclipse.jgit.lib.Config;
import org.eclipse.jgit.storage.file.FileBasedConfig;
import org.eclipse.jgit.util.FS;
import org.eclipse.jgit.util.SystemReader;

final class AndroidGitConfig extends SystemReader.Delegate {
    private final File directory;

    private AndroidGitConfig(File directory, SystemReader current) {
        super(current);
        this.directory = directory;
    }

    static synchronized void install(File directory) {
        SystemReader current = SystemReader.getInstance();
        if (!(current instanceof AndroidGitConfig)) {
            SystemReader.setInstance(new AndroidGitConfig(directory, current));
        }
    }

    @Override public FileBasedConfig openSystemConfig(Config parent, FS fs) {
        return new FileBasedConfig(parent, new File(directory, "git-system.config"), fs);
    }

    @Override public FileBasedConfig openUserConfig(Config parent, FS fs) {
        return new FileBasedConfig(parent, new File(directory, "git-user.config"), fs);
    }

    @Override public FileBasedConfig openJGitConfig(Config parent, FS fs) {
        return new FileBasedConfig(parent, new File(directory, "jgit.config"), fs);
    }
}
