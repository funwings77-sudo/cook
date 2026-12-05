package com.sotdam.api.billing;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** 플랫폼으로 돈이 들어온 거래. gross = vat + channelFee + net (원 단위 정확). */
@Entity
@Table(name = "purchases")
@Getter
@Setter
public class Purchase {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long userId;
    /** SUBSCRIPTION RECIPE CLASS TIP PARTNER_PRO DATA_API */
    private String kind;
    private String channel;
    private String plan;
    private String billingPeriod;
    private Long targetId;
    private Long payeeId;
    private long gross;
    private long vat;
    private long channelFee;
    private long net;
    private boolean refunded;
    private Instant refundedAt;
    private String externalId;
    private Instant paidAt = Instant.now();
    private String ym;
    private String paymentOrderNo;
}
