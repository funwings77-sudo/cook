package com.sotdam.api.revenue;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity
@Table(name = "settlement_runs")
@Getter
@Setter
public class SettlementRun {
    @Id
    private String ym;
    private Instant closedAt;
    private Long closedBy;
    private String summaryJson;

    public interface Repo extends JpaRepository<SettlementRun, String> {}
}
