package com.sotdam.api.revenue;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "revenue_policy")
@Getter
@Setter
public class PolicyEntity {
    @Id
    private Integer id;
    private String policyJson;
    private Instant updatedAt;
    private Long updatedBy;
}
