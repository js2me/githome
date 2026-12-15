package com.js2me.githome.notifications;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import java.util.concurrent.TimeUnit;

public class NotificationJob extends JobService {
    private static final int ID = 7372;

    static void schedule(Context context) {
        var scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(ID) != null) return;
        var job = new JobInfo.Builder(ID, new ComponentName(context, NotificationJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(TimeUnit.MINUTES.toMillis(15))
            .setPersisted(true)
            .build();
        if (scheduler.schedule(job) != JobScheduler.RESULT_SUCCESS) throw new IllegalStateException();
    }

    static void cancel(Context context) {
        context.getSystemService(JobScheduler.class).cancel(ID);
    }

    @Override public boolean onStartJob(JobParameters params) {
        var runtime = NotificationRuntime.get(this);
        return !runtime.fast() && runtime.start(this, () -> jobFinished(params, false));
    }

    @Override public boolean onStopJob(JobParameters params) {
        NotificationRuntime.get(this).cancel(this);
        return false;
    }
}
