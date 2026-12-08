package com.sotdam.api.learning;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.course.ClassLesson;
import com.sotdam.api.course.LessonService;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 클래스 학습: 강의 진도 → 과제 사진 제출 → 크리에이터 채점 → 수료 확인서(공인 자격 아님).
 * 진도·제출·수료는 강의를 볼 수 있는 사람(산 사람·마스터 패스·팀 이용권)만. 미리보기 강의는 진도만 남길 수 있다.
 */
@Service
public class LearningService {
    public static final String NOTICE = "솥담 수료 확인서이며 국가·민간 공인 자격이 아니에요";
    private static final SecureRandom RND = new SecureRandom();

    public record PublicUser(long id, String displayName) {}
    public record SubmissionView(long id, long classId, String classTitle, long lessonId, String lessonTitle, String assignment, PublicUser student,
                                 String photoUrl, String note, String createdAt, String status, Integer score, String feedback, String gradedAt) {}
    public record CertificateView(String code, String userName, String classTitle, String creatorName, String issuedAt, int lessons, int minutes,
                                  String verifyUrl, String notice) {}

    /** 409 NOT_ELIGIBLE — 남은 강의·과제 수를 함께 내려준다 */
    public static class NotEligible extends ApiException {
        public final int remainingLessons, remainingAssignments;
        public NotEligible(int lessons, int assignments) {
            super(HttpStatus.CONFLICT, "NOT_ELIGIBLE", "아직 수료할 수 없어요. 남은 강의 " + lessons + "개 · 통과하지 않은 과제 " + assignments + "개");
            this.remainingLessons = lessons;
            this.remainingAssignments = assignments;
        }
    }

    private final ClassCourseRepository courses;
    private final ClassLesson.Repo lessons;
    private final LessonService lessonService;
    private final Learning.ProgressRepo progress;
    private final Learning.SubmissionRepo submissions;
    private final Learning.CertificateRepo certificates;
    private final StorageService storage;
    private final UserRepository users;
    private final NotificationService notifications;
    private final String webBase;

    public LearningService(ClassCourseRepository courses, ClassLesson.Repo lessons, LessonService lessonService, Learning.ProgressRepo progress,
                           Learning.SubmissionRepo submissions, Learning.CertificateRepo certificates, StorageService storage, UserRepository users,
                           NotificationService notifications, @Value("${sotdam.web-base-url}") String webBase) {
        this.courses = courses;
        this.lessons = lessons;
        this.lessonService = lessonService;
        this.progress = progress;
        this.submissions = submissions;
        this.certificates = certificates;
        this.storage = storage;
        this.users = users;
        this.notifications = notifications;
        this.webBase = webBase.replaceAll("/$", "");
    }

    private ClassCourse course(long classId) {
        return courses.findById(classId).filter(ClassCourse::isActive).orElseThrow(() -> ApiException.notFound("클래스"));
    }

    private ClassLesson lesson(long classId, long lessonId) {
        return lessons.findById(lessonId).filter(l -> l.getCourseId().equals(classId)).orElseThrow(() -> ApiException.notFound("강의"));
    }

    private String requireAccess(ClassCourse c, long uid) {
        String access = lessonService.access(c, uid);
        if ("NONE".equals(access)) throw ApiException.planRequired();
        return access;
    }

    // ───── 진도 ─────

    @Transactional
    public void setProgress(long classId, long lessonId, long uid, boolean completed) {
        ClassCourse c = course(classId);
        ClassLesson l = lesson(classId, lessonId);
        if (!l.isPreview()) requireAccess(c, uid);
        var existing = progress.findByUserIdAndLessonId(uid, lessonId);
        if (completed && existing.isEmpty()) {
            Learning.Progress p = new Learning.Progress();
            p.setUserId(uid); p.setClassId(classId); p.setLessonId(lessonId);
            progress.save(p);
        } else if (!completed) existing.ifPresent(progress::delete);
    }

    // ───── 과제 ─────

    @Transactional
    public SubmissionView submit(long classId, long lessonId, long uid, String photoUploadId, String note) {
        ClassCourse c = course(classId);
        ClassLesson l = lesson(classId, lessonId);
        requireAccess(c, uid);
        if (l.getAssignment() == null || l.getAssignment().isBlank()) throw ApiException.invalid("과제가 없는 강의예요");
        if (uid == c.getCreatorId()) throw ApiException.invalid("내 클래스에는 과제를 낼 수 없어요");
        if (photoUploadId == null || photoUploadId.isBlank()) throw ApiException.invalid("과제 사진을 올려 주세요");
        if (note != null && note.length() > 1000) throw ApiException.invalid("메모는 1000자까지예요");
        String fileId = storage.requireOwned(photoUploadId, uid, "ASSIGNMENT").getId();
        var last = submissions.findFirstByUserIdAndLessonIdOrderByIdDesc(uid, lessonId).orElse(null);
        if (last != null && "PASSED".equals(last.getStatus())) throw ApiException.conflict("이미 통과한 과제예요");
        Learning.Submission s;
        if (last != null && "PENDING".equals(last.getStatus())) s = last; // 채점 전이면 사진만 바꾼다
        else { s = new Learning.Submission(); s.setClassId(classId); s.setLessonId(lessonId); s.setUserId(uid); s.setCreatorId(c.getCreatorId()); }
        s.setPhotoFileId(fileId); s.setNote(note == null || note.isBlank() ? null : note.trim()); s.setStatus("PENDING"); s.setCreatedAt(Instant.now());
        submissions.save(s);
        String student = users.findById(uid).map(User::getDisplayName).orElse("수강생");
        notifications.notify(c.getCreatorId(), "ASSIGNMENT_SUBMITTED", "새 과제가 들어왔어요", null, "{student} · {course} · {lesson}",
                NotificationService.p("student", student, "course", c.getTitle(), "lesson", l.getTitle()), "/studio/submissions");
        return view(s, c, l);
    }

    @Transactional(readOnly = true)
    public List<SubmissionView> mine(long classId, long uid) {
        ClassCourse c = course(classId);
        return submissions.findByUserIdAndClassIdOrderByIdDesc(uid, classId).stream()
                .map(s -> view(s, c, lessons.findById(s.getLessonId()).orElse(null))).toList();
    }

    @Transactional(readOnly = true)
    public List<SubmissionView> studio(long creatorId, String status) {
        List<Learning.Submission> list = status == null || "PENDING".equals(status) ? submissions.findByCreatorIdAndStatusOrderByIdAsc(creatorId, "PENDING")
                : "ALL".equals(status) ? submissions.findByCreatorIdOrderByIdDesc(creatorId)
                : submissions.findByCreatorIdAndStatusOrderByIdAsc(creatorId, status);
        return list.stream().map(s -> view(s, courses.findById(s.getClassId()).orElse(null), lessons.findById(s.getLessonId()).orElse(null))).toList();
    }

    @Transactional
    public SubmissionView grade(long id, long creatorId, Integer score, Boolean passed, String feedback) {
        Learning.Submission s = submissions.findById(id).filter(x -> x.getCreatorId() == creatorId).orElseThrow(() -> ApiException.notFound("과제"));
        if (passed == null) throw ApiException.invalid("통과 여부(passed)를 골라 주세요");
        if (score == null || score < 0 || score > 100) throw ApiException.invalid("점수는 0~100이에요");
        if (feedback == null || feedback.isBlank() || feedback.length() > 2000) throw ApiException.invalid("피드백을 1~2000자로 적어 주세요");
        s.setScore(score); s.setFeedback(feedback.trim()); s.setStatus(passed ? "PASSED" : "RETRY"); s.setGradedAt(Instant.now());
        ClassCourse c = courses.findById(s.getClassId()).orElse(null);
        ClassLesson l = lessons.findById(s.getLessonId()).orElse(null);
        notifications.notify(s.getUserId(), "ASSIGNMENT_GRADED", passed ? "과제를 통과했어요" : "과제를 다시 해 볼까요?", null,
                "{lesson} · {score}점 · {feedback}", NotificationService.p("lesson", l == null ? "과제" : l.getTitle(), "score", score, "feedback", feedback.trim()), "/classes/" + s.getClassId());
        return view(s, c, l);
    }

    // ───── 수료 확인서 ─────

    @Transactional
    public CertificateView issue(long classId, long uid) {
        ClassCourse c = course(classId);
        var existing = certificates.findByUserIdAndClassId(uid, classId);
        if (existing.isPresent()) return view(existing.get());
        requireAccess(c, uid);
        if (uid == c.getCreatorId()) throw ApiException.invalid("내 클래스는 수료할 수 없어요");
        List<ClassLesson> all = lessons.findByCourseIdOrderByOrdAscIdAsc(classId);
        if (all.isEmpty()) throw ApiException.conflict("강의가 아직 없어요");
        Set<Long> done = progress.findByUserIdAndClassId(uid, classId).stream().map(Learning.Progress::getLessonId).collect(Collectors.toSet());
        Set<Long> passed = new HashSet<>();
        for (Learning.Submission s : submissions.findByUserIdAndClassIdOrderByIdDesc(uid, classId)) if ("PASSED".equals(s.getStatus())) passed.add(s.getLessonId());
        int remainingLessons = (int) all.stream().filter(l -> !done.contains(l.getId())).count();
        int remainingAssignments = (int) all.stream().filter(l -> l.getAssignment() != null && !l.getAssignment().isBlank() && !passed.contains(l.getId())).count();
        if (remainingLessons > 0 || remainingAssignments > 0) throw new NotEligible(remainingLessons, remainingAssignments);
        Learning.Certificate cert = new Learning.Certificate();
        cert.setCode(newCode()); cert.setUserId(uid); cert.setClassId(classId);
        cert.setLessons(all.size()); cert.setMinutes(all.stream().mapToInt(ClassLesson::getMinutes).sum());
        certificates.save(cert);
        notifications.notify(uid, "CERTIFICATE_ISSUED", "수료 확인서가 나왔어요", null, "{title} · 확인 코드 {code}", NotificationService.p("title", c.getTitle(), "code", cert.getCode()), "/certificates/" + cert.getCode());
        return view(cert);
    }

    @Transactional(readOnly = true)
    public List<CertificateView> myCertificates(long uid) { return certificates.findByUserIdOrderByIdDesc(uid).stream().map(this::view).toList(); }

    @Transactional(readOnly = true)
    public CertificateView verify(String code) {
        return certificates.findByCode(code == null ? "" : code.trim().toUpperCase()).map(this::view).orElseThrow(() -> ApiException.notFound("수료 확인서"));
    }

    /** 지원서에 붙일 내 확인서(코드로) */
    @Transactional(readOnly = true)
    public List<String> ownedCodes(long uid, List<String> codes) {
        if (codes == null || codes.isEmpty()) return List.of();
        if (codes.size() > 10) throw ApiException.invalid("확인서는 10개까지 붙일 수 있어요");
        Map<String, Learning.Certificate> mine = certificates.findByUserIdOrderByIdDesc(uid).stream()
                .collect(Collectors.toMap(Learning.Certificate::getCode, x -> x));
        return codes.stream().map(x -> x == null ? "" : x.trim().toUpperCase()).distinct().peek(code -> {
            if (!mine.containsKey(code)) throw ApiException.invalid("내 수료 확인서가 아니에요: " + code);
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<CertificateView> byCodes(List<String> codes) {
        return codes.stream().filter(x -> !x.isBlank()).map(certificates::findByCode).flatMap(java.util.Optional::stream).map(this::view).toList();
    }

    CertificateView view(Learning.Certificate cert) {
        ClassCourse c = courses.findById(cert.getClassId()).orElse(null);
        String userName = users.findById(cert.getUserId()).map(User::getDisplayName).orElse("수강생");
        String creatorName = c == null ? "" : users.findById(c.getCreatorId()).map(User::getDisplayName).orElse("");
        return new CertificateView(cert.getCode(), userName, c == null ? "" : c.getTitle(), creatorName, cert.getIssuedAt().toString(),
                cert.getLessons(), cert.getMinutes(), webBase + "/certificates/" + cert.getCode(), NOTICE);
    }

    private SubmissionView view(Learning.Submission s, ClassCourse c, ClassLesson l) {
        String student = users.findById(s.getUserId()).map(User::getDisplayName).orElse("수강생");
        return new SubmissionView(s.getId(), s.getClassId(), c == null ? "" : c.getTitle(), s.getLessonId(), l == null ? "" : l.getTitle(),
                l == null || l.getAssignment() == null ? "" : l.getAssignment(), new PublicUser(s.getUserId(), student),
                storage.urlForId(s.getPhotoFileId()).orElse(null), s.getNote(), s.getCreatedAt().toString(), s.getStatus(), s.getScore(), s.getFeedback(),
                s.getGradedAt() == null ? null : s.getGradedAt().toString());
    }

    private String newCode() {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder("SD-");
            for (int i = 0; i < 4; i++) sb.append(alphabet.charAt(RND.nextInt(alphabet.length())));
            sb.append('-');
            for (int i = 0; i < 4; i++) sb.append(alphabet.charAt(RND.nextInt(alphabet.length())));
            if (!certificates.existsByCode(sb.toString())) return sb.toString();
        }
        throw new IllegalStateException("확인 코드를 만들지 못했어요");
    }
}
