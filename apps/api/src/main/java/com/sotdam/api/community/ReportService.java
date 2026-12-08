package com.sotdam.api.community;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.jobs.Job;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 신고 → 운영자 처리. HIDE_TARGET은 레시피(status=HIDDEN)·요리 후기·질문·답변을 숨긴다.
 * JOB은 채용 공고를 숨긴다(jobs.hidden). USER 신고는 자동으로 숨기지 않고(계정 정지는 회원 관리 화면에서) 처리 완료로만 기록한다.
 * 같은 대상의 열린 신고는 함께 처리하고, 신고한 사람 모두에게 REPORT_RESOLVED 알림.
 */
@Service
public class ReportService {
    public static final List<String> TARGETS = List.of("RECIPE", "COOK", "THREAD", "ANSWER", "USER", "JOB");

    public record ReportView(long id, String targetType, long targetId, String reason, PublicUsers.PublicUser reporter, String createdAt,
                             String status, String preview, String note) {}

    private final CommunityRepos.Reports reports;
    private final CommunityRepos.Threads threads;
    private final CommunityRepos.Answers answers;
    private final CommunityRepos.PublicCooks cooks;
    private final RecipeRepository recipes;
    private final UserRepository users;
    private final PublicUsers publicUsers;
    private final NotificationService notifications;
    private final Job.Repo jobs;

    public ReportService(CommunityRepos.Reports reports, CommunityRepos.Threads threads, CommunityRepos.Answers answers, CommunityRepos.PublicCooks cooks,
                         RecipeRepository recipes, UserRepository users, PublicUsers publicUsers, NotificationService notifications, Job.Repo jobs) {
        this.reports = reports;
        this.threads = threads;
        this.answers = answers;
        this.cooks = cooks;
        this.recipes = recipes;
        this.users = users;
        this.publicUsers = publicUsers;
        this.notifications = notifications;
        this.jobs = jobs;
    }

    private static String cut(String s) { return s == null ? "" : s.length() > 120 ? s.substring(0, 120) + "…" : s; }

    /** 대상이 있는지 확인하고 미리보기 글을 만든다 */
    private String preview(String type, long id) {
        return switch (type) {
            case "RECIPE" -> recipes.findById(id).filter(r -> !"PRIVATE".equals(r.getStatus())).map(r -> cut(r.getTitle())).orElseThrow(() -> ApiException.notFound("레시피"));
            case "COOK" -> cooks.findById(id).filter(c -> c.isPublicReview()).map(c -> cut(c.getPublicComment() == null ? "(사진·영상 후기)" : c.getPublicComment()))
                    .orElseThrow(() -> ApiException.notFound("요리 후기"));
            case "THREAD" -> threads.findById(id).map(t -> cut(t.getTitle())).orElseThrow(() -> ApiException.notFound("질문"));
            case "ANSWER" -> answers.findById(id).map(a -> cut(a.getBody())).orElseThrow(() -> ApiException.notFound("답변"));
            case "USER" -> users.findById(id).map(u -> cut(u.getDisplayName())).orElseThrow(() -> ApiException.notFound("회원"));
            default -> jobs.findById(id).map(j -> cut(j.getTitle())).orElseThrow(() -> ApiException.notFound("채용 공고"));
        };
    }

    @Transactional
    public void create(long uid, String targetType, Long targetId, String reason) {
        if (targetType == null || !TARGETS.contains(targetType)) throw ApiException.invalid("신고 대상 종류가 올바르지 않아요");
        if (targetId == null) throw ApiException.invalid("신고 대상이 필요해요");
        String r = reason == null ? "" : reason.strip();
        if (r.length() < 2 || r.length() > 1000) throw ApiException.invalid("신고 사유는 2~1,000자예요");
        String preview = preview(targetType, targetId);
        if (reports.existsByReporterIdAndTargetTypeAndTargetIdAndStatus(uid, targetType, targetId, "OPEN")) return; // 같은 신고 반복은 한 번만
        CommunityRepos.Report rep = new CommunityRepos.Report();
        rep.setReporterId(uid); rep.setTargetType(targetType); rep.setTargetId(targetId); rep.setReason(r); rep.setPreview(preview);
        reports.save(rep);
    }

    public ReportView view(CommunityRepos.Report r) {
        return new ReportView(r.getId(), r.getTargetType(), r.getTargetId(), r.getReason(), publicUsers.of(r.getReporterId(), null),
                r.getCreatedAt().toString(), r.getStatus(), r.getPreview(), r.getNote());
    }

    @Transactional(readOnly = true)
    public List<ReportView> list(String status) {
        List<CommunityRepos.Report> list = "ALL".equals(status) ? reports.findTop200ByOrderByCreatedAtDesc() : reports.findTop200ByStatusOrderByCreatedAtDesc("OPEN");
        return list.stream().map(this::view).toList();
    }

    @Transactional
    public ReportView resolve(long adminId, long id, String action, String note) {
        CommunityRepos.Report r = reports.findById(id).orElseThrow(() -> ApiException.notFound("신고"));
        if (!"OPEN".equals(r.getStatus())) throw ApiException.conflict("이미 처리한 신고예요");
        if (!"DISMISS".equals(action) && !"HIDE_TARGET".equals(action)) throw ApiException.invalid("action은 DISMISS 또는 HIDE_TARGET이에요");
        if (note != null && note.length() > 1000) throw ApiException.invalid("메모는 1,000자까지예요");
        List<CommunityRepos.Report> batch;
        if ("HIDE_TARGET".equals(action)) {
            hide(r.getTargetType(), r.getTargetId());
            batch = reports.findByTargetTypeAndTargetIdAndStatus(r.getTargetType(), r.getTargetId(), "OPEN");
        } else batch = List.of(r);
        Instant now = Instant.now();
        for (CommunityRepos.Report x : batch) {
            x.setStatus("HIDE_TARGET".equals(action) ? "ACTIONED" : "DISMISSED");
            x.setNote(note == null || note.isBlank() ? null : note.strip());
            x.setResolvedBy(adminId);
            x.setResolvedAt(now);
            notifications.notify(x.getReporterId(), "REPORT_RESOLVED", "신고를 처리했어요", null,
                    "HIDE_TARGET".equals(action) ? "신고한 내용을 확인하고 조치했어요. 알려 주셔서 고마워요" : "신고한 내용을 확인했지만 운영 정책 위반은 아니었어요", null, null);
        }
        return view(r);
    }

    private void hide(String type, long id) {
        switch (type) {
            case "RECIPE" -> recipes.findById(id).ifPresent(x -> x.setStatus("HIDDEN"));
            case "COOK" -> cooks.findById(id).ifPresent(x -> x.setHidden(true));
            case "THREAD" -> threads.findById(id).ifPresent(x -> x.setHidden(true));
            case "ANSWER" -> answers.findById(id).ifPresent(a -> {
                a.setHidden(true);
                threads.findById(a.getThreadId()).ifPresent(t -> {
                    t.setAnswerCount(Math.max(0, t.getAnswerCount() - 1));
                    if (a.getId().equals(t.getAcceptedAnswerId())) { t.setAcceptedAnswerId(null); t.setStatus("OPEN"); }
                });
            });
            case "JOB" -> jobs.findById(id).ifPresent(j -> j.setHidden(true));
            default -> { } // USER: 자동 숨김 없음
        }
    }
}
