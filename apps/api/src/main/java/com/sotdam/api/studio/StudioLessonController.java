package com.sotdam.api.studio;

import com.sotdam.api.course.LessonService;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/studio/classes/{classId}/lessons")
public class StudioLessonController {
    private final LessonService lessons;

    public StudioLessonController(LessonService lessons) { this.lessons = lessons; }

    @GetMapping
    public List<LessonService.StudioLessonView> list(@PathVariable long classId) { return lessons.studioList(classId, CurrentUser.id()); }

    @PostMapping
    public LessonService.StudioLessonView create(@PathVariable long classId, @RequestBody LessonService.LessonInput in) {
        return lessons.save(classId, null, CurrentUser.id(), in);
    }

    @PutMapping("/{lessonId}")
    public LessonService.StudioLessonView update(@PathVariable long classId, @PathVariable long lessonId, @RequestBody LessonService.LessonInput in) {
        return lessons.save(classId, lessonId, CurrentUser.id(), in);
    }

    @DeleteMapping("/{lessonId}")
    public ResponseEntity<Void> delete(@PathVariable long classId, @PathVariable long lessonId) {
        lessons.delete(classId, lessonId, CurrentUser.id());
        return ResponseEntity.noContent().build();
    }
}
