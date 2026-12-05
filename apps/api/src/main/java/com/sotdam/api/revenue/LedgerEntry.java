package com.sotdam.api.revenue;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** 복식부기 원장 한 줄. 같은 txnId의 차변 합 = 대변 합. */
@Entity
@Table(name = "ledger_entries")
@Getter
@Setter
public class LedgerEntry {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String txnId;
    private Instant occurredAt;
    private String ym;
    private String account;
    private long debit;
    private long credit;
    private String ref;
    private String memo;
}
