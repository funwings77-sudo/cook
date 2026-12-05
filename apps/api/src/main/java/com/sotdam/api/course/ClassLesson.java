package com.sotdam.api.course;

import jakarta.persistence.*;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
@Table(name = "class_lessons")
@Getter
@Setter
public class ClassLesson {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long courseId;
    private int ord;
    private String title;
    private int minutes;
    private boolean preview;
    private String videoFileId;
    private String videoUrl;
    /** v3: 과제(사진 제출 → 크리에이터 채점). 비어 있으면 과제 없음 */
    private String assignment;

    public interface Repo extends JpaRepository<ClassLesson, Long> {
        List<ClassLesson> findByCourseIdOrderByOrdAscIdAsc(Long courseId);
    }
}
