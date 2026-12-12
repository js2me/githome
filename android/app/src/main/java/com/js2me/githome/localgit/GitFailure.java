package com.js2me.githome.localgit;

final class GitFailure extends Exception {
    final String code;

    GitFailure(String code) {
        super(code);
        this.code = code;
    }
}
