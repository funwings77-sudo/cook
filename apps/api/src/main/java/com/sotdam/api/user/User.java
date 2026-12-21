package com.sotdam.api.user;

import com.sotdam.api.common.JsonConverters;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "users")
@Getter
@Setter
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String email;
    private String passwordHash;
    private String displayName;
    /** 콤마 구분 역할 목록 */
    private String roles;
    private boolean adultVerified;
    private LocalDate birthDate;
    @Convert(converter = JsonConverters.StringList.class)
    private List<String> avoidIngredients = new ArrayList<>();
    @Convert(converter = JsonConverters.StringList.class)
    private List<String> pantry = new ArrayList<>();
    private String unit = "HOUSEHOLD";
    private boolean suspended;
    private Instant createdAt = Instant.now();
    /** 탈퇴 시각(탈퇴하면 개인정보를 지우고 이 값만 남긴다) */
    private Instant deletedAt;
    /** 만 14세 이상이라고 확인한 시각(가입할 때) */
    private Instant ageConfirmedAt;

    public List<String> roleList() { return Arrays.stream(roles.split(",")).filter(s -> !s.isBlank()).toList(); }
    public boolean has(Role r) { return roleList().contains(r.name()); }
    public void setRoleList(List<String> list) { this.roles = String.join(",", list); }
}
