package com.sotdam.api.revenue;

import com.sotdam.api.common.Months;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Service;

/**
 * 계정 체계
 *  CASH                      현금·PG/스토어 미수
 *  CHANNEL_FEE               결제 채널 수수료(비용)
 *  VAT_PAYABLE / VAT_INPUT   부가세 예수금 / 대급금
 *  REVENUE:{STREAM}          플랫폼 매출(공급가)
 *  CREATOR_COST:{STREAM}     크리에이터 배분 비용
 *  CREATOR_PAYABLE:{userId}  크리에이터·판매자 미지급금
 *  WITHHOLDING_PAYABLE       원천세 예수금
 *  AD_RECEIVABLE:{userId}    광고주 미수금
 *  REFUND                    환불(매출 차감)
 */
@Service
public class LedgerService {
    public interface Repo extends JpaRepository<LedgerEntry, Long> {
        Page<LedgerEntry> findByYmOrderByIdDesc(String ym, Pageable p);
        Page<LedgerEntry> findAllByOrderByIdDesc(Pageable p);
        @Query("select coalesce(sum(e.credit - e.debit), 0) from LedgerEntry e where e.ym = :ym and e.account like 'REVENUE:%'")
        long revenueFor(String ym);
        @Query("select coalesce(sum(e.debit), 0) - coalesce(sum(e.credit), 0) from LedgerEntry e")
        long imbalance();
        java.util.List<LedgerEntry> findByRef(String ref);
    }

    private final Repo repo;

    public LedgerService(Repo repo) { this.repo = repo; }

    public Txn txn(String ref, String memo) { return new Txn(ref, memo); }

    public final class Txn {
        private final String id = UUID.randomUUID().toString();
        private final String ref;
        private final String memo;
        private final Instant at = Instant.now();
        private final List<LedgerEntry> lines = new ArrayList<>();

        private Txn(String ref, String memo) { this.ref = ref; this.memo = memo; }

        public Txn debit(String account, long amount) { return line(account, amount, 0); }
        public Txn credit(String account, long amount) { return line(account, 0, amount); }

        private Txn line(String account, long d, long c) {
            if (d == 0 && c == 0) return this;
            if (d < 0 || c < 0) { long t = d; d = -c; c = -t; } // 음수는 반대편으로
            LedgerEntry e = new LedgerEntry();
            e.setTxnId(id); e.setOccurredAt(at); e.setYm(Months.ym(at));
            e.setAccount(account); e.setDebit(Math.max(d, 0)); e.setCredit(Math.max(c, 0));
            e.setRef(ref); e.setMemo(memo);
            lines.add(e);
            return this;
        }

        /** 차변 = 대변이 아니면 저장하지 않고 실패한다. 호출하는 서비스의 트랜잭션 안에서 저장된다. */
        public void post() {
            long d = lines.stream().mapToLong(LedgerEntry::getDebit).sum();
            long c = lines.stream().mapToLong(LedgerEntry::getCredit).sum();
            if (d != c) throw new IllegalStateException("원장 불균형 " + ref + ": 차변 " + d + " ≠ 대변 " + c);
            repo.saveAll(lines);
        }
    }

    public Page<LedgerEntry> list(String ym, Pageable p) {
        return ym == null ? repo.findAllByOrderByIdDesc(p) : repo.findByYmOrderByIdDesc(ym, p);
    }

    public long revenueFor(String ym) { return repo.revenueFor(ym); }
    public long imbalance() { return repo.imbalance(); }

    /** ref로 기록된 분개를 모두 반대로(차변↔대변) 새 ref에 기록한다. 이미 되돌렸으면 0을 돌려준다. */
    public int reverse(String ref, String newRef, String memo) {
        if (!repo.findByRef(newRef).isEmpty()) return 0;
        java.util.List<LedgerEntry> src = repo.findByRef(ref);
        Txn t = txn(newRef, memo);
        for (LedgerEntry e : src) t.line(e.getAccount(), e.getCredit(), e.getDebit());
        t.post();
        return src.size();
    }
}
