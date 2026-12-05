package com.sotdam.api.course;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.learning.Learning;
import com.sotdam.api.team.TeamAccess;
import com.sotdam.api.upload.StorageService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 강의 목록·재생 권한. 산 사람 · 마스터 패스(포함 클래스) · 팀 이용권(포함 클래스, access=TEAM) · 크리에이터 본인은 전부, 그 외엔 미리보기 강의만.
 * v3: 강의별 과제·내 진도·내 과제 제출 상태와 클래스 진도(완료/전체·수료 코드)를 함께 내려준다.
 */
@Service
public class LessonService {
    private final ClassLesson.Repo lessons;
    private final ClassCourseRepository courses;
    private final PurchaseRepository purchases;
    private final EntitlementService entitlements;
    private final StorageService storage;
    @org.springframework.beans.factory.annotation.Autowired
    private TeamAccess teamAccess;
    @org.springframework.beans.factory.annotation.Autowired
    private Learning.ProgressRepo progress;
    @org.springframework.beans.factory.annotation.Autowired
    private Learning.SubmissionRepo submissions;
    @org.springframework.beans.factory.annotation.Autowired
    private Learning.CertificateRepo certificates;

    public LessonService(ClassLesson.Repo lessons, ClassCourseRepository courses, PurchaseRepository purchases, EntitlementService entitlements, StorageService storage) {
        this.lessons = lessons;
        this.courses = courses;
        this.purchases = purchases;
        this.entitlements = entitlements;
        this.storage = storage;
    }

    public record SubmissionState(long id, String status, Integer score, String feedback) {}
    public record LessonView(long id, int order, String title, int minutes, boolean preview, boolean locked, boolean hasVideo,
                             String assignment, Boolean completed, SubmissionState submission) {}
    public record StudioLessonView(long id, int order, String title, int minutes, boolean preview, boolean locked, boolean hasVideo, String videoUrl,
                                   String assignment) {}
    public record Progress(int completed, int total, int percent, String certificateCode) {}
    public record Lessons(String access, List<LessonView> lessons, Progress progress) {}
    public record Playback(String url, String expiresAt, String kind) {}

    public String access(ClassCourse c, Long uid) {
        if (uid == null) return "NONE";
        if (uid.equals(c.getCreatorId())) return "CREATOR";
        if (purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(uid, "CLASS", c.getId())) return "OWNED";
        if (c.isIncludedInMaster() && entitlements.classIncluded(uid)) return "MASTER";
        if (c.isIncludedInMaster() && teamAccess.hasTeamAccess(uid)) return "TEAM";
        return "NONE";
    }

    private static boolean hasVideo(ClassLesson l) { return l.getVideoFileId() != null || (l.getVideoUrl() != null && !l.getVideoUrl().isBlank()); }

    @Transactional(readOnly = true)
    public Lessons list(long courseId, Long uid) {
        ClassCourse c = courses.findById(courseId).filter(ClassCourse::isActive).orElseThrow(() -> ApiException.notFound("클래스"));
        String access = access(c, uid);
        List<ClassLesson> all = lessons.findByCourseIdOrderByOrdAscIdAsc(courseId);
        if (uid == null) return new Lessons(access, all.stream()
                .map(l -> new LessonView(l.getId(), l.getOrd(), l.getTitle(), l.getMinutes(), l.isPreview(), "NONE".equals(access) && !l.isPreview(), hasVideo(l),
                        blankToNull(l.getAssignment()), null, null))
                .toList(), null);
        Set<Long> done = progress.findByUserIdAndClassId(uid, courseId).stream().map(Learning.Progress::getLessonId).collect(Collectors.toSet());
        Map<Long, Learning.Submission> latest = new HashMap<>();
        for (Learning.Submission s : submissions.findByUserIdAndClassIdOrderByIdDesc(uid, courseId)) latest.putIfAbsent(s.getLessonId(), s);
        List<LessonView> views = all.stream().map(l -> {
            Learning.Submission s = latest.get(l.getId());
            return new LessonView(l.getId(), l.getOrd(), l.getTitle(), l.getMinutes(), l.isPreview(), "NONE".equals(access) && !l.isPreview(), hasVideo(l),
                    blankToNull(l.getAssignment()), done.contains(l.getId()),
                    s == null ? null : new SubmissionState(s.getId(), s.getStatus(), s.getScore(), s.getFeedback()));
        }).toList();
        int completed = (int) all.stream().filter(l -> done.contains(l.getId())).count();
        int total = all.size();
        String code = certificates.findByUserIdAndClassId(uid, courseId).map(Learning.Certificate::getCode).orElse(null);
        return new Lessons(access, views, new Progress(completed, total, total == 0 ? 0 : completed * 100 / total, code));
    }

    @Transactional(readOnly = true)
    public Playback play(long courseId, long lessonId, Long uid) {
        ClassCourse c = courses.findById(courseId).filter(ClassCourse::isActive).orElseThrow(() -> ApiException.notFound("클래스"));
        ClassLesson l = lessons.findById(lessonId).filter(x -> x.getCourseId().equals(courseId)).orElseThrow(() -> ApiException.notFound("강의"));
        if (!l.isPreview() && "NONE".equals(access(c, uid))) throw ApiException.planRequired();
        if (l.getVideoFileId() != null) {
            String url = storage.urlForId(l.getVideoFileId()).orElseThrow(() -> ApiException.notFound("강의 영상"));
            return new Playback(url, storage.signedExpiry().toString(), "MP4");
        }
        if (l.getVideoUrl() != null && !l.getVideoUrl().isBlank())
            return new Playback(l.getVideoUrl(), storage.signedExpiry().toString(), l.getVideoUrl().contains(".m3u8") ? "HLS" : "EXTERNAL");
        throw ApiException.notFound("강의 영상(준비 중)");
    }

    // ───── 스튜디오 ─────

    private ClassCourse owned(long courseId, long uid) {
        ClassCourse c = courses.findById(courseId).orElseThrow(() -> ApiException.notFound("클래스"));
        if (c.getCreatorId() != uid) throw ApiException.forbidden("내 클래스가 아니에요");
        return c;
    }

    @Transactional(readOnly = true)
    public List<StudioLessonView> studioList(long courseId, long uid) {
        owned(courseId, uid);
        return lessons.findByCourseIdOrderByOrdAscIdAsc(courseId).stream().map(this::studioView).toList();
    }

    private StudioLessonView studioView(ClassLesson l) {
        String url = l.getVideoFileId() != null ? storage.urlForId(l.getVideoFileId()).orElse(null) : l.getVideoUrl();
        return new StudioLessonView(l.getId(), l.getOrd(), l.getTitle(), l.getMinutes(), l.isPreview(), false, hasVideo(l), url, blankToNull(l.getAssignment()));
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s; }

    /** assignment: null이면 그대로 두고, ""이면 과제를 지운다(v3) */
    public record LessonInput(String title, Integer minutes, Boolean preview, String videoUploadId, String videoUrl, Integer order, String assignment) {}

    @Transactional
    public StudioLessonView save(long courseId, Long lessonId, long uid, LessonInput in) {
        ClassCourse c = owned(courseId, uid);
        if (in.title() == null || in.title().isBlank() || in.title().length() > 160) throw ApiException.invalid("강의 제목을 1~160자로 써 주세요");
        if (in.minutes() == null || in.minutes() < 1 || in.minutes() > 600) throw ApiException.invalid("강의 길이는 1~600분이에요");
        if (in.videoUrl() != null && !in.videoUrl().isBlank() && !in.videoUrl().startsWith("https://"))
            throw ApiException.invalid("외부 영상 주소는 https:// 로 시작해야 해요");
        List<ClassLesson> all = lessons.findByCourseIdOrderByOrdAscIdAsc(courseId);
        ClassLesson l = lessonId == null ? new ClassLesson()
                : all.stream().filter(x -> x.getId().equals(lessonId)).findFirst().orElseThrow(() -> ApiException.notFound("강의"));
        if (lessonId == null) { l.setCourseId(courseId); l.setOrd(all.size() + 1); }
        if (in.order() != null) l.setOrd(Math.max(1, in.order()));
        l.setTitle(in.title().trim()); l.setMinutes(in.minutes()); l.setPreview(Boolean.TRUE.equals(in.preview()));
        if (in.videoUploadId() != null) { l.setVideoFileId(storage.requireOwned(in.videoUploadId(), uid, "LESSON_VIDEO").getId()); l.setVideoUrl(null); }
        else if (in.videoUrl() != null) { l.setVideoUrl(in.videoUrl().isBlank() ? null : in.videoUrl()); if (!in.videoUrl().isBlank()) l.setVideoFileId(null); }
        if (in.assignment() != null) l.setAssignment(checkAssignment(in.assignment()));
        lessons.save(l);
        syncCourse(c);
        return studioView(l);
    }

    static String checkAssignment(String a) {
        if (a == null || a.isBlank()) return null;
        if (a.length() > 1000) throw ApiException.invalid("과제 설명은 1000자까지예요");
        return a.trim();
    }

    /** PUT /studio/classes/{classId}/lessons/{lessonId}/assignment — 과제만 바꾼다("" 이면 과제 없음) */
    @Transactional
    public StudioLessonView setAssignment(long courseId, long lessonId, long uid, String assignment) {
        owned(courseId, uid);
        ClassLesson l = lessons.findById(lessonId).filter(x -> x.getCourseId().equals(courseId)).orElseThrow(() -> ApiException.notFound("강의"));
        l.setAssignment(checkAssignment(assignment));
        return studioView(l);
    }

    @Transactional
    public void delete(long courseId, long lessonId, long uid) {
        ClassCourse c = owned(courseId, uid);
        lessons.findById(lessonId).filter(x -> x.getCourseId().equals(courseId)).ifPresent(lessons::delete);
        lessons.flush();
        syncCourse(c);
    }

    /** 강의 수·총 길이를 클래스에 반영(시청 분 상한 계산에 쓰인다) */
    private void syncCourse(ClassCourse c) {
        List<ClassLesson> all = lessons.findByCourseIdOrderByOrdAscIdAsc(c.getId());
        if (all.isEmpty()) return;
        c.setLessons(all.size());
        c.setTotalMinutes(all.stream().mapToInt(ClassLesson::getMinutes).sum());
    }
}
