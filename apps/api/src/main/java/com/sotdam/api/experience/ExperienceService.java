package com.sotdam.api.experience;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.RevenuePolicy;
import com.sotdam.api.revenue.Stream;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.UserRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 양조장·쿠킹 스튜디오 체험 예약 중개. 수수료 10%(파트너 프로 −2%p), 마스터 패스 회원 10% 할인(할인분은 플랫폼 부담). */
@Service
public class ExperienceService {
    public interface Experiences extends JpaRepository<Experience, Long> {
        List<Experience> findByActiveTrueOrderByIdDesc();
        List<Experience> findByHostIdOrderByIdDesc(Long hostId);
    }
    public interface Slots extends JpaRepository<Experience.Slot, Long> {
        List<Experience.Slot> findByExperienceIdAndStartsAtAfterOrderByStartsAt(Long experienceId, Instant after);
    }
    public interface Bookings extends JpaRepository<Experience.Booking, Long> {
        List<Experience.Booking> findByExperienceIdInOrderByIdDesc(List<Long> experienceIds);
        List<Experience.Booking> findByYm(String ym);
        List<Experience.Booking> findByPaymentOrderNo(String paymentOrderNo);
        List<Experience.Booking> findTop50ByUserIdOrderByIdDesc(Long userId);
    }

    public record SlotView(long id, String startsAt, int remaining) {}
    public record ExperienceView(long id, String title, String coverUrl, RecipeDtos.CreatorSummary host, String region, long priceKrw,
                                 int minutes, boolean adultOnly, String summary, List<SlotView> slots) {}
    public record BookingResult(long bookingId, long amountKrw) {}

    private final Experiences experiences;
    private final Slots slots;
    private final Bookings bookings;
    private final RecipeMapper mapper;
    private final UserRepository users;
    private final PolicyService policy;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;
    private final CreatorProfileRepository profiles;
    private final EntitlementService entitlements;
    private final com.sotdam.api.notify.NotificationService notifications;
    private final com.sotdam.api.revenue.ReversalService reversals;

    public ExperienceService(Experiences experiences, Slots slots, Bookings bookings, RecipeMapper mapper, UserRepository users, PolicyService policy,
                             LedgerService ledger, EarningLineRepository earnings, CreatorProfileRepository profiles, EntitlementService entitlements,
                             com.sotdam.api.notify.NotificationService notifications, com.sotdam.api.revenue.ReversalService reversals) {
        this.notifications = notifications;
        this.reversals = reversals;
        this.experiences = experiences;
        this.slots = slots;
        this.bookings = bookings;
        this.mapper = mapper;
        this.users = users;
        this.policy = policy;
        this.ledger = ledger;
        this.earnings = earnings;
        this.profiles = profiles;
        this.entitlements = entitlements;
    }

    public ExperienceView view(Experience e) {
        var s = slots.findByExperienceIdAndStartsAtAfterOrderByStartsAt(e.getId(), Instant.now()).stream()
                .map(x -> new SlotView(x.getId(), x.getStartsAt().toString(), x.getCapacity() - x.getBooked())).toList();
        return new ExperienceView(e.getId(), e.getTitle(), e.getCoverUrl(), mapper.creator(e.getHostId()), e.getRegion(), e.getPriceKrw(),
                e.getTotalMinutes(), e.isAdultOnly(), e.getSummary(), s);
    }

    @Transactional(readOnly = true)
    public List<ExperienceView> list(Long viewerId) {
        boolean adult = viewerId != null && users.findById(viewerId).map(u -> u.isAdultVerified()).orElse(false);
        return experiences.findByActiveTrueOrderByIdDesc().stream().filter(e -> adult || !e.isAdultOnly()).map(this::view).toList();
    }

    @Transactional(readOnly = true)
    public ExperienceView get(long id, Long viewerId) {
        Experience e = experiences.findById(id).filter(Experience::isActive).orElseThrow(() -> ApiException.notFound("체험"));
        if (e.isAdultOnly() && (viewerId == null || !users.findById(viewerId).map(u -> u.isAdultVerified()).orElse(false))) throw ApiException.adultRequired();
        return view(e);
    }

    public record Quote(long amountKrw, String orderName) {}

    /** 결제 전 검사·금액 계산(좌석을 잡지 않는다) */
    @Transactional(readOnly = true)
    public Quote quote(long userId, long experienceId, long slotId, int people) {
        Experience e = check(userId, experienceId, slotId, people);
        long list = e.getPriceKrw() * people;
        long amount = "MASTER".equals(entitlements.planOf(userId)) ? MoneyCalculator.pct(list, new BigDecimal("0.9")) : list;
        return new Quote(amount, e.getTitle() + " " + people + "명");
    }

    private Experience check(long userId, long experienceId, long slotId, int people) {
        if (people < 1 || people > 10) throw ApiException.invalid("인원은 1~10명이에요");
        Experience e = experiences.findById(experienceId).filter(Experience::isActive).orElseThrow(() -> ApiException.notFound("체험"));
        if (e.isAdultOnly() && !users.findById(userId).map(u -> u.isAdultVerified()).orElse(false)) throw ApiException.adultRequired();
        Experience.Slot s = slots.findById(slotId).filter(x -> x.getExperienceId().equals(experienceId)).orElseThrow(() -> ApiException.notFound("시간"));
        if (s.getStartsAt().isBefore(Instant.now())) throw ApiException.conflict("이미 지난 시간이에요");
        if (s.getCapacity() - s.getBooked() < people) throw ApiException.conflict("남은 자리가 부족해요");
        return e;
    }

    @Transactional
    public BookingResult book(long userId, long experienceId, long slotId, int people) { return book(userId, experienceId, slotId, people, null); }

    @Transactional
    public BookingResult book(long userId, long experienceId, long slotId, int people, String paymentOrderNo) {
        Experience e = check(userId, experienceId, slotId, people);
        Experience.Slot s = slots.findById(slotId).orElseThrow();
        s.setBooked(s.getBooked() + people);

        RevenuePolicy p = policy.current();
        long list = e.getPriceKrw() * people;
        long amount = "MASTER".equals(entitlements.planOf(userId)) ? MoneyCalculator.pct(list, new BigDecimal("0.9")) : list;
        boolean partnerPro = profiles.findById(e.getHostId()).map(CreatorProfile::isPartnerPro).orElse(false);
        BigDecimal rate = partnerPro ? p.bookingCommissionRate().subtract(p.partnerProCommissionDiscount()) : p.bookingCommissionRate();
        long commission = MoneyCalculator.pct(list, rate);       // 수수료는 정가 기준
        long hostNet = list - commission;                         // 호스트는 할인과 무관하게 정가 기준 정산
        long discount = list - amount;                            // 마스터 할인은 플랫폼이 부담
        long pgFee = MoneyCalculator.pct(amount, p.channelFee("WEB_PG"));
        long commissionSupply = MoneyCalculator.supplyOf(commission, p.vatRate());

        Experience.Booking b = new Experience.Booking();
        b.setUserId(userId); b.setExperienceId(experienceId); b.setSlotId(slotId); b.setPeople(people);
        b.setAmount(amount); b.setCommission(commission); b.setHostNet(hostNet); b.setStatus("CONFIRMED"); b.setYm(Months.ym(b.getCreatedAt()));
        b.setPaymentOrderNo(paymentOrderNo);
        bookings.save(b);
        ledger.txn("BOOKING:" + b.getId(), "체험 예약 중개")
                .debit("CASH", amount - pgFee)
                .debit("CHANNEL_FEE", pgFee)
                .debit("DISCOUNT:MASTER", discount)
                .credit("CREATOR_PAYABLE:" + e.getHostId(), hostNet)
                .credit("VAT_PAYABLE", commission - commissionSupply)
                .credit("REVENUE:BOOKING", commissionSupply)
                .post();
        earnings.save(new EarningLine(e.getHostId(), b.getYm(), Stream.BOOKING_SALE, hostNet, false, "BOOKING:" + b.getId(),
                e.getTitle() + " " + people + "명 · " + list + "원 − 수수료 " + commission + "원"));
        String when = s.getStartsAt().atZone(Months.KST).toLocalDateTime().toString().replace('T', ' ');
        notifications.notify(userId, "BOOKING_CONFIRMED", "예약이 확정됐어요", null, "{title} · {when} · {people}명", com.sotdam.api.notify.NotificationService.p("title", e.getTitle(), "when", when, "people", people), "/experiences/" + e.getId());
        notifications.notify(e.getHostId(), "NEW_BOOKING", "새 예약이 들어왔어요", null, "{title} · {when} · {people}명", com.sotdam.api.notify.NotificationService.p("title", e.getTitle(), "when", when, "people", people), "/studio/bookings");
        return new BookingResult(b.getId(), amount);
    }

    /** 결제 취소에 따른 예약 취소: 좌석 반환 + 원장 역분개 + 호스트 정산 회수 */
    @Transactional
    public void cancelByPaymentOrderNo(String orderNo, String reason) {
        for (Experience.Booking b : bookings.findByPaymentOrderNo(orderNo)) {
            if (!"CONFIRMED".equals(b.getStatus())) continue;
            b.setStatus("CANCELED");
            b.setCanceledAt(Instant.now());
            slots.findById(b.getSlotId()).ifPresent(s -> s.setBooked(Math.max(0, s.getBooked() - b.getPeople())));
            reversals.reverse("BOOKING:" + b.getId(), "체험 예약 취소 · " + reason);
            experiences.findById(b.getExperienceId()).ifPresent(e ->
                    notifications.notify(e.getHostId(), "PAYMENT_CANCELED", "예약이 취소됐어요", null, "{title} {people}명 · {reason}",
                            com.sotdam.api.notify.NotificationService.p("title", e.getTitle(), "people", b.getPeople(), "reason", reason), "/studio/bookings"));
        }
    }

    public record MyBooking(long id, long experienceId, String experience, String startsAt, int people, long amountKrw, String status, String paymentOrderNo) {}

    @Transactional(readOnly = true)
    public List<MyBooking> mine(long userId) {
        return bookings.findTop50ByUserIdOrderByIdDesc(userId).stream().map(b -> new MyBooking(b.getId(), b.getExperienceId(),
                experiences.findById(b.getExperienceId()).map(Experience::getTitle).orElse("체험"),
                slots.findById(b.getSlotId()).map(s -> s.getStartsAt().toString()).orElse(null),
                b.getPeople(), b.getAmount(), b.getStatus(), b.getPaymentOrderNo())).toList();
    }
}
