package com.sotdam.api.b2b;

import com.sotdam.api.security.CurrentUser;
import org.springframework.web.bind.annotation.*;

/** 브랜드 성과 리포트(캠페인 주인만) · 마스터 B2B 요약 */
@RestController
@RequestMapping("/api/v1")
public class B2bController {
    private final CampaignReportService reports;
    private final B2bRevenue revenue;

    public B2bController(CampaignReportService reports, B2bRevenue revenue) {
        this.reports = reports;
        this.revenue = revenue;
    }

    @GetMapping("/studio/campaigns/{id}/report")
    public CampaignReportService.Report report(@PathVariable long id) { return reports.report(id, CurrentUser.id()); }

    @GetMapping("/master/b2b")
    public B2bRevenue.B2bSummary b2b(@RequestParam(required = false) String month) { return revenue.summary(B2bRevenue.month(month)); }
}
