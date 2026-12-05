package com.sotdam.api.course;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ClassCourseRepository extends JpaRepository<ClassCourse, Long> {
    List<ClassCourse> findByActiveTrueOrderByIdDesc();
    List<ClassCourse> findByCreatorIdOrderByIdDesc(Long creatorId);
}
