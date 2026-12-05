package com.sotdam.api.course;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "class_courses")
@Getter
@Setter
public class ClassCourse {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long creatorId;
    private String title;
    private String coverUrl;
    private int lessons;
    private int totalMinutes;
    private long priceKrw;
    private String difficulty;
    private boolean includedInMaster;
    private String summary;
    private boolean active = true;
}
