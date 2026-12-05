package com.sotdam.api.revenue;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "statements")
@Getter
@Setter
public class Statement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long payeeId;
    private String ym;
    private long gross;
    private long carriedOver;
    private long adjustments;
    private long total;
    private long withholdingTax;
    private long vat;
    private long payable;
    /** CLOSED(지급 대기) PAID CARRIED(최소 지급액 미달·마이너스 → 다음 달로) */
    private String status;
    private LocalDate payoutDate;
    private String linesJson;
    private Instant createdAt = Instant.now();
    private Instant paidAt;
}
