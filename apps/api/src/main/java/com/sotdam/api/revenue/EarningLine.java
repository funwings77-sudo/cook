package com.sotdam.api.revenue;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** 크리에이터·사업자에게 지급할 금액 한 줄(월·스트림별). 환불 회수는 adjustment=true, 음수. */
@Entity
@Table(name = "earning_lines")
@Getter
@Setter
@NoArgsConstructor
public class EarningLine {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long payeeId;
    private String ym;
    private String stream;
    private long amount;
    private boolean adjustment;
    private String ref;
    private String description;
    private Instant createdAt = Instant.now();

    public EarningLine(Long payeeId, String ym, Stream stream, long amount, boolean adjustment, String ref, String description) {
        this.payeeId = payeeId; this.ym = ym; this.stream = stream.name(); this.amount = amount;
        this.adjustment = adjustment; this.ref = ref; this.description = description;
    }
}
