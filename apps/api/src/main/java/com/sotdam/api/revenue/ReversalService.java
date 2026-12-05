package com.sotdam.api.revenue;

import com.sotdam.api.common.Months;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 주문·예약 취소: 원장 역분개 + 크리에이터·판매자 수익을 이번 달 조정(음수)으로 회수 */
@Service
public class ReversalService {
    private final LedgerService ledger;
    private final EarningLineRepository earnings;

    public ReversalService(LedgerService ledger, EarningLineRepository earnings) {
        this.ledger = ledger;
        this.earnings = earnings;
    }

    @Transactional
    public void reverse(String ref, String memo) {
        String newRef = "CANCEL:" + ref;
        if (ledger.reverse(ref, newRef, memo) == 0) return; // 이미 처리됨(또는 원래 분개 없음)
        String ym = Months.currentYm();
        for (EarningLine l : earnings.findByRef(ref)) {
            if (l.getAmount() == 0) continue;
            earnings.save(new EarningLine(l.getPayeeId(), ym, Stream.valueOf(l.getStream()), -l.getAmount(), true, newRef, memo + " 회수"));
        }
    }
}
