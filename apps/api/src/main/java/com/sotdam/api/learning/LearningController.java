package com.sotdam.api.learning;

import com.sotdam.api.common.GlobalExceptionHandler;
import com.sotdam.api.course.LessonService;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 학습(진도·과제·수료 확인서). 수료 확인서 확인(GET /certificates/{code})은 로그인 없이. */
@RestController
@RequestMapping("/api/v1")
public class LearningController {
    private final LearningService learning;
    private final LessonService lessons;

    public LearningController(LearningService learning, LessonService lessons) {
        this.learning = learning;
        this.lessons = lessons;
    }

    @ExceptionHandler(LearningService.NotEligible.class)
    public ResponseEntity<GlobalExceptionHandler.ErrorBody> notEligible(LearningService.NotEligible e) {
        return ResponseEntity.status(e.status()).body(new GlobalExceptionHandler.ErrorBody(e.code(), e.getMessage(), Map.of(
                "remaining", String.valueOf(e.remainingLessons + e.remainingAssignments),
                "remainingLessons", String.valueOf(e.remainingLessons),
                "remainingAssignments", String.valueOf(e.remainingAssignments))));
    }

    public record ProgressBody(Boolean completed) {}

    @PostMapping("/classes/{id}/lessons/{lessonId}/progress")
    public ResponseEntity<Void> progress(@PathVariable long id, @PathVariable long lessonId, @RequestBody(required = false) ProgressBody b) {
        learning.setProgress(id, lessonId, CurrentUser.id(), b == null || b.completed() == null || b.completed());
        return ResponseEntity.noContent().build();
    }

    public record SubmitBody(String photoUploadId, String note) {}

    @PostMapping("/classes/{id}/lessons/{lessonId}/submissions")
    public LearningService.SubmissionView submit(@PathVariable long id, @PathVariable long lessonId, @RequestBody SubmitBody b) {
        return learning.submit(id, lessonId, CurrentUser.id(), b.photoUploadId(), b.note());
    }

    @GetMapping("/classes/{id}/submissions/mine")
    public List<LearningService.SubmissionView> mine(@PathVariable long id) { return learning.mine(id, CurrentUser.id()); }

    @PostMapping("/classes/{id}/certificate")
    public LearningService.CertificateView certificate(@PathVariable long id) { return learning.issue(id, CurrentUser.id()); }

    @GetMapping("/me/certificates")
    public List<LearningService.CertificateView> myCertificates() { return learning.myCertificates(CurrentUser.id()); }

    @GetMapping("/certificates/{code}")
    public LearningService.CertificateView verify(@PathVariable String code) { return learning.verify(code); }

    // ───── 스튜디오(크리에이터) ─────

    public record AssignmentBody(String assignment) {}

    @PutMapping("/studio/classes/{classId}/lessons/{lessonId}/assignment")
    public LessonService.StudioLessonView assignment(@PathVariable long classId, @PathVariable long lessonId, @RequestBody AssignmentBody b) {
        return lessons.setAssignment(classId, lessonId, CurrentUser.id(), b.assignment());
    }

    @GetMapping("/studio/submissions")
    public List<LearningService.SubmissionView> studioSubmissions(@RequestParam(required = false) String status) {
        return learning.studio(CurrentUser.id(), status);
    }

    public record GradeBody(Integer score, Boolean passed, String feedback) {}

    @PostMapping("/studio/submissions/{id}/grade")
    public LearningService.SubmissionView grade(@PathVariable long id, @RequestBody GradeBody b) {
        return learning.grade(id, CurrentUser.id(), b.score(), b.passed(), b.feedback());
    }
}
