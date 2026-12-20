package com.sotdam.api.extract;

import com.sotdam.api.common.ApiException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * 레시피 추출 작업(서버 메모리). 사진은 30초~1분, 영상은 몇 분 걸려 요청 한 번(nginx 120초)으로 기다리지 않고
 * 작업 id 를 돌려준 뒤 화면이 GET 으로 진행 상황을 묻는다. 서버를 다시 켜면 진행 중인 작업은 사라진다(횟수는 성공해야 세므로 손해 없음).
 *  - 한 사람은 한 번에 작업 하나
 *  - 사진: 동시에 3개 · 영상: 하나씩(디스크·CPU) · 기다리는 영상은 3개까지
 *  - 끝난 작업은 1시간 뒤 지운다
 */
@Component
public class ExtractJobs {
    private static final Logger log = LoggerFactory.getLogger(ExtractJobs.class);
    static final Duration KEEP = Duration.ofHours(1);

    public interface Work { ExtractDtos.Result run(Job job) throws Exception; }

    public static final class Job {
        final String id = UUID.randomUUID().toString().replace("-", "");
        final long uid;
        final String source;
        final Instant createdAt = Instant.now();
        volatile String status = "QUEUED";
        volatile String stage;
        volatile int progress;
        volatile ExtractDtos.Result result;
        volatile String errorCode;
        volatile String errorMessage;
        volatile Instant finishedAt;

        Job(long uid, String source, String firstStage) { this.uid = uid; this.source = source; this.stage = firstStage; }

        /** 진행 상황 알리기(화면에 그대로 보인다) */
        public void stage(String text, int pct) { this.stage = text; this.progress = Math.max(this.progress, Math.min(99, pct)); }

        boolean active() { return "QUEUED".equals(status) || "RUNNING".equals(status); }

        ExtractDtos.JobView view() { return new ExtractDtos.JobView(id, source, status, stage, progress, result, errorCode, errorMessage); }
    }

    private final Map<String, Job> jobs = new ConcurrentHashMap<>();
    private final ExecutorService photos = pool("extract-photo", 3, 30);
    private final ExecutorService videos = pool("extract-video", 1, 3);

    private static ExecutorService pool(String name, int threads, int queue) {
        return new ThreadPoolExecutor(threads, threads, 60, TimeUnit.SECONDS, new LinkedBlockingQueue<>(queue), r -> {
            Thread t = new Thread(r, name);
            t.setDaemon(true);
            return t;
        });
    }

    /** 작업 시작. cleanup: 작업이 끝나거나 시작하지 못했을 때 꼭 부를 정리(임시 파일 지우기) */
    public ExtractDtos.JobView start(long uid, String source, String firstStage, Work work, Runnable cleanup) {
        sweep();
        boolean busy = jobs.values().stream().anyMatch(j -> j.uid == uid && j.active());
        if (busy) { cleanup.run(); throw ApiException.conflict("이미 레시피를 읽고 있어요. 끝난 뒤에 다시 해 주세요"); }
        Job job = new Job(uid, source, firstStage);
        jobs.put(job.id, job);
        Runnable task = () -> {
            job.status = "RUNNING";
            try {
                job.result = work.run(job);
                job.progress = 100;
                job.stage = "다 읽었어요";
                job.status = "DONE";
            } catch (ApiException e) {
                fail(job, e.code(), e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                fail(job, "AI_UNAVAILABLE", "읽기가 중간에 멈췄어요. 다시 시도해 주세요");
            } catch (Exception e) {
                log.warn("레시피 추출 실패: source={} error={}", source, e.getClass().getSimpleName());
                fail(job, "AI_UNAVAILABLE", "레시피를 읽지 못했어요. 잠시 뒤 다시 시도해 주세요");
            } finally {
                job.finishedAt = Instant.now();
                try { cleanup.run(); } catch (Exception ignored) { /* 임시 파일 정리 실패는 다음 정리에서 */ }
            }
        };
        try {
            ("VIDEO".equals(source) ? videos : photos).execute(task);
        } catch (RejectedExecutionException e) {
            jobs.remove(job.id);
            cleanup.run();
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "BUSY", "지금 읽어 달라는 요청이 몰려 있어요. 1~2분 뒤 다시 해 주세요");
        }
        return job.view();
    }

    private static void fail(Job job, String code, String message) {
        job.errorCode = code;
        job.errorMessage = message;
        job.status = "FAILED";
    }

    /** 내 작업만 볼 수 있다 */
    public ExtractDtos.JobView get(String id, long uid) {
        Job j = id == null ? null : jobs.get(id);
        if (j == null || j.uid != uid) throw ApiException.notFound("레시피 읽기 작업");
        return j.view();
    }

    void sweep() {
        Instant cut = Instant.now().minus(KEEP);
        jobs.values().removeIf(j -> j.finishedAt != null && j.finishedAt.isBefore(cut));
    }
}
