package com.sotdam.api.commerce;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** 판매자 1명 단위 주문(장바구니에 판매자가 여럿이면 판매자별로 나뉜다). */
@Entity
@Table(name = "shop_orders")
@Getter
@Setter
public class ShopOrder {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long buyerId;
    private Long sellerId;
    private String itemsDesc;
    private long amount;
    private long commission;
    private long sellerNet;
    private long pgFee;
    private Long attributionRecipeId;
    private Long attributionCreatorId;
    private String status;
    private Instant createdAt = Instant.now();
    private String ym;
    private String paymentOrderNo;
    private Instant canceledAt;
    /** v3: 주문 상품 줄 "|{productId}:{qty}:{금액}|" — 캠페인 리포트(랜딩 상품 구매) */
    private String productLines;
}
