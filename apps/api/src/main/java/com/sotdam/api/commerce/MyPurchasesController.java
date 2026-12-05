package com.sotdam.api.commerce;

import com.sotdam.api.experience.ExperienceService;
import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 구매자 쪽 주문·예약 내역 */
@RestController
@RequestMapping("/api/v1/me")
public class MyPurchasesController {
    private final CommerceService commerce;
    private final ExperienceService experiences;

    public MyPurchasesController(CommerceService commerce, ExperienceService experiences) {
        this.commerce = commerce;
        this.experiences = experiences;
    }

    @GetMapping("/orders")
    public List<CommerceService.MyOrder> orders() { return commerce.mine(CurrentUser.id()); }

    @GetMapping("/bookings")
    public List<ExperienceService.MyBooking> bookings() { return experiences.mine(CurrentUser.id()); }
}
