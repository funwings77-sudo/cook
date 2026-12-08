package com.sotdam.api.ferment;

import com.sotdam.api.notify.NotificationService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 15분마다: 시간이 된 배치 단계(BATCH_STEP)와 먹이 시간이 지난 발효종(STARTER_FEED)을 알린다.
 * 단계는 한 번만(notified 표시), 먹이는 주기마다 한 번만(feedNotifiedAt ≥ nextFeedAt 이면 건너뜀).
 * 하루 넘게 지난 단계는 알리지 않고 표시만 한다(과거 날짜로 만든 배치가 알림을 쏟아내지 않게).
 */
@Component
public class BatchScheduler {
    private final BatchController.Repo repo;
    private final NotificationService notifications;

    public BatchScheduler(BatchController.Repo repo, NotificationService notifications) {
        this.repo = repo;
        this.notifications = notifications;
    }

    @Scheduled(fixedDelay = 15 * 60 * 1000L, initialDelay = 60 * 1000L)
    public void scheduled() { runDue(Instant.now()); }

    /** 돌려준 값 = 보낸 알림 수 */
    @Transactional
    public int runDue(Instant now) {
        int sent = 0;
        for (FermentBatch b : repo.findByStatus("ACTIVE")) {
            List<FermentBatch.TimelineItem> t = b.timeline();
            boolean changed = false;
            for (int i = 0; i < t.size(); i++) {
                var it = t.get(i);
                if (it.done() || Boolean.TRUE.equals(it.notified())) continue;
                Instant at = Instant.parse(it.at());
                if (at.isAfter(now)) continue;
                if (at.isAfter(now.minus(Duration.ofDays(1)))) {
                    notifications.notifyTitle(b.getUserId(), "BATCH_STEP", "{name} · 할 일이 있어요", NotificationService.p("name", b.getName()), it.text(), "/me/batches/" + b.getId());
                    sent++;
                }
                t.set(i, new FermentBatch.TimelineItem(it.at(), it.text(), it.done(), true));
                changed = true;
            }
            if (changed) b.timeline(t);
            if (b.getNextFeedAt() != null && !b.getNextFeedAt().isAfter(now)
                    && (b.getFeedNotifiedAt() == null || b.getFeedNotifiedAt().isBefore(b.getNextFeedAt()))) {
                notifications.notify(b.getUserId(), "STARTER_FEED", "{name} · 먹이 줄 시간이에요", NotificationService.p("name", b.getName()),
                        "발효종이 배고파요. 먹이를 주고 기록을 남겨 주세요", null, "/me/batches/" + b.getId());
                b.setFeedNotifiedAt(now);
                sent++;
            }
        }
        return sent;
    }
}
