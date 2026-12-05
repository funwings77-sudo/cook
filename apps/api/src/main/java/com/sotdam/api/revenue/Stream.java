package com.sotdam.api.revenue;

/** 크리에이터·사업자 수익 스트림. passThrough = 판매 대금(플랫폼 비용이 아닌 판매자 몫). */
public enum Stream {
    SUB_POOL(false, true), CLASS_POOL(false, true), AD_SHARE(false, true), PAID_RECIPE(false, true), CLASS_SALE(false, true),
    TIP(false, true), COMMERCE_SALE(true, false), COMMERCE_ATTRIBUTION(false, true), BOOKING_SALE(true, false),
    TIEUP(false, true), DATA_LICENSE(false, true),
    DATA_API(false, true), TEAM_POOL(false, true), // v3 B2B(B3): 데이터 API 매출 50% · 팀 이용권 매출 50%
    LIVE_SALE(false, true), SPONSORSHIP(false, true); // v4(S1): 라이브 판매 80% · 브랜드 협찬비 85%

    public final boolean passThrough;
    /** 사업자에게 지급 시 용역 대가로 VAT를 더해 지급하는 스트림 */
    public final boolean serviceFee;

    Stream(boolean passThrough, boolean serviceFee) { this.passThrough = passThrough; this.serviceFee = serviceFee; }
}
