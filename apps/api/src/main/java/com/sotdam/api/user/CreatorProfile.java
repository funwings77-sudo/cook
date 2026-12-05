package com.sotdam.api.user;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

/** 크리에이터(개인)·사업자 공통 프로필. 정산·라이선스·파트너 프로 설정을 담는다. */
@Entity
@Table(name = "creator_profiles")
@Getter
@Setter
public class CreatorProfile {
    @Id
    private Long userId;
    private String handle;
    /** INDIVIDUAL(개인: 원천징수 3.3%) / BUSINESS(사업자: 세금계산서) */
    private String kind;
    private String bio;
    private boolean verified;
    private boolean dataLicenseOptIn;
    private boolean partnerPro;
    private String payoutBank;
    private String payoutAccountMasked;
    private String businessRegNo;
    private String liquorLicense;
    private int followers;

    public boolean isBusiness() { return "BUSINESS".equals(kind); }
}
