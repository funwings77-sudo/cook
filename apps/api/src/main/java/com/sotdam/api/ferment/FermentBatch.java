package com.sotdam.api.ferment;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.sotdam.api.common.Json;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import tools.jackson.core.type.TypeReference;

@Entity
@Table(name = "ferment_batches")
@Getter
@Setter
public class FermentBatch {
    /** notified: 단계 알림(BATCH_STEP)을 보냈는가 — 화면에는 내려가지 않는다(BatchController가 뷰로 바꿈) */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record TimelineItem(String at, String text, boolean done, Boolean notified) {}
    /** v3: ph · photoUploadId(BATCH_PHOTO) · kind(LOG|FEED) 추가. 옛 기록은 null로 읽힌다. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Log(String at, Double tempC, Double gravity, String note, Double ph, String photoUploadId, String kind) {}

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    private Long recipeId;
    private String name;
    private Instant startedAt;
    private String status;
    private String timelineJson = "[]";
    private String logsJson = "[]";
    // v3
    private String kind = "OTHER";
    private Double og;
    private Double targetFg;
    private Integer feedEveryHours;
    private Instant nextFeedAt;
    private Instant feedNotifiedAt;
    private Integer rating;
    private String finishNote;
    private Instant finishedAt;
    // v4(S2): 스타일 가이드 코드 · 측정 기기 토큰(해시만 저장, 배치마다 1개)
    private String style;
    private String deviceTokenHash;
    private String deviceTokenLast4; // 화면에 "••••abcd"로만 보여 주는 끝 4자
    private Instant deviceTokenCreatedAt;
    private Instant deviceLastReadingAt;

    public List<TimelineItem> timeline() { return new ArrayList<>(Json.read(timelineJson, new TypeReference<List<TimelineItem>>() {})); }
    public void timeline(List<TimelineItem> t) { timelineJson = Json.write(t); }
    public List<Log> logs() { return new ArrayList<>(Json.read(logsJson, new TypeReference<List<Log>>() {})); }
    public void logs(List<Log> l) { logsJson = Json.write(l); }
}
