package com.js2me.githome.plays;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.SystemClock;
import java.util.concurrent.TimeUnit;

/** Fallback when Android cannot grant more foreground service time. No secrets in intents or job extras. */
public class PlayRecoveryJob extends JobService {
    private static final int ID = 7371;
    private Thread worker;

    static boolean schedule(Context context) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        var job = new JobInfo.Builder(ID, new ComponentName(context, PlayRecoveryJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setBackoffCriteria(10_000, JobInfo.BACKOFF_POLICY_LINEAR)
            .build();
        return scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS;
    }

    static void cancel(Context context) {
        context.getSystemService(JobScheduler.class).cancel(ID);
    }

    @Override public boolean onStartJob(JobParameters params) {
        worker = new Thread(() -> {
            try {
                var queue = PlayStore.get(this);
                // Reuse the granted execution window. Scheduling each read as a separate
                // failed job would make Android increase the delay even on healthy networks.
                long until = SystemClock.elapsedRealtime() + TimeUnit.MINUTES.toMillis(8);
                while (queue.active() && SystemClock.elapsedRealtime() < until) {
                    queue.poll();
                    if (queue.active()) Thread.sleep(5_000L);
                }
                if (!Thread.currentThread().isInterrupted()) jobFinished(params, queue.active());
            } catch (InterruptedException stopped) {
                Thread.currentThread().interrupt();
            } catch (Exception ignored) {
                if (!Thread.currentThread().isInterrupted()) jobFinished(params, true);
            }
        }, "ScheduledPlayRecovery");
        worker.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return true;
    }
}
