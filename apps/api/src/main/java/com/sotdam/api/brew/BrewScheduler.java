package com.sotdam.api.brew;

import com.sotdam.api.common.Months;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** v4 B2: 매일 아침 9시(KST) 유통기한 7일 안 재료 알림(INVENTORY_EXPIRING, 사용자마다 하루 한 번) */
@Component
public class BrewScheduler {
    private final InventoryController inventory;

    public BrewScheduler(InventoryController inventory) { this.inventory = inventory; }

    @Scheduled(cron = "0 0 9 * * *", zone = "Asia/Seoul")
    public void expiry() { inventory.runExpiry(Months.today()); }
}
