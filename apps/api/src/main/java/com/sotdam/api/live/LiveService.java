package com.sotdam.api.live;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.billing.Purchase;
import com.sotdam.api.billing.PurchaseRepository;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.course.ClassLesson;
import com.sotdam.api.course.ClassWatch;
import com.sotdam.api.market.V4;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeMapper;
import com.sotdam.api.recipe.RecipeService;
import com.sotdam.api.revenue.EarningLine;
import com.sotdam.api.revenue.EarningLineRepository;
import com.sotdam.api.revenue.LedgerService;
import com.sotdam.api.revenue.MoneyCalculator;
import com.sotdam.api.revenue.PolicyService;
import com.sotdam.api.revenue.Stream;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A1 라이브 강좌.
 * 권한: 크리에이터 본인(CREATOR) · 무료(FREE) · 1회 결제(PURCHASED) · 마스터 패스 포함(MASTER) · 연결 클래스 구매자(CLASS_OWNER), 그 밖은 LOCKED.
 * 입장 링크(외부 방송 주소)는 시작 10분 전부터 권한 있는 사람에게만(아니면 403 PLAN_REQUIRED / 409 NOT_READY). 크리에이터는 언제든.
 * 결제(LIVE): 크리에이터 80%(순매출 × 80%, LIVE_SALE 즉시 확정), 나머지 공급가는 REVENUE:LIVE_FEE. 환불 시 회수.
 * 마스터 패스 포함 라이브는 MASTER 회원의 첫 입장을 클래스 풀 근거(class_watches, 라이브 길이만큼 1회)로 남긴다 — 시청 분 대신 참석 수.
 */
@Service
public class LiveService {
    static final Set<String> LEVELS = Set.of("EASY", "MEDIUM", "CHALLENGE");

    public record LiveView(long id, String title, String summary, String coverUrl, RecipeDtos.CreatorSummary creator, Long classId, String startsAt,
                           int minutes, long priceKrw, boolean includedInMaster, Integer capacity, long rsvpCount, String status, String level,
                           boolean rsvpByMe, String access, Long replayLessonId, boolean replayAvailable, String replayUrl) {}

    public record JoinView(String url, String opensAt, String endsAt) {}

    public record LiveInput(String title, String summary, String coverUploadId, Long classId, String startsAt, Integer minutes, Long priceKrw,
                            Boolean includedInMaster, Integer capacity, String level, String streamUrl) {}

    public record Attendee(UserRef user, String rsvpAt, boolean paid) {}
    public record UserRef(long id, String displayName) {}

    public record Quote(String orderName, long amount) {}

    private final Live.Repo lives;
    private final Live.RsvpRepo rsvps;
    private final RecipeMapper mapper;
    private final EntitlementService entitlements;
    private final PurchaseRepository purchases;
    private final ClassCourseRepository classes;
    private final ClassLesson.Repo lessons;
    private final ClassWatch.Repo watches;
    private final StorageService storage;
    private final NotificationService notifications;
    private final PolicyService policy;
    private final LedgerService ledger;
    private final EarningLineRepository earnings;
    private final UserRepository users;

    public LiveService(Live.Repo lives, Live.RsvpRepo rsvps, RecipeMapper mapper, EntitlementService entitlements, PurchaseRepository purchases,
                       ClassCourseRepository classes, ClassLesson.Repo lessons, ClassWatch.Repo watches, StorageService storage,
                       NotificationService notifications, PolicyService policy, LedgerService ledger, EarningLineRepository earnings, UserRepository users) {
        this.lives = lives;
        this.rsvps = rsvps;
        this.mapper = mapper;
        this.entitlements = entitlements;
        this.purchases = purchases;
        this.classes = classes;
        this.lessons = lessons;
        this.watches = watches;
        this.storage = storage;
        this.notifications = notifications;
        this.policy = policy;
        this.ledger = ledger;
        this.earnings = earnings;
        this.users = users;
    }

    // ───────── 보는 사람 ─────────

    public String access(Live l, Long uid) {
        if (uid != null && uid.equals(l.getCreatorId())) return "CREATOR";
        if (l.getPriceKrw() == 0) return "FREE";
        if (uid == null) return "LOCKED";
        if (purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(uid, "LIVE", l.getId())) return "PURCHASED";
        if (l.isIncludedInMaster() && entitlements.classIncluded(uid)) return "MASTER";
        if (l.getClassId() != null && purchases.existsByUserIdAndKindAndTargetIdAndRefundedFalse(uid, "CLASS", l.getClassId())) return "CLASS_OWNER";
        return "LOCKED";
    }

    public LiveView view(Live l, Long uid) {
        Instant now = Instant.now();
        String access = access(l, uid);
        boolean rsvp = uid != null && rsvps.findByLiveIdAndUserId(l.getId(), uid).isPresent();
        return new LiveView(l.getId(), l.getTitle(), l.getSummary(), l.getCoverUrl(), mapper.creator(l.getCreatorId()), l.getClassId(),
                l.getStartsAt().toString(), l.getMinutes(), l.getPriceKrw(), l.isIncludedInMaster(), l.getCapacity(), rsvps.countByLiveId(l.getId()),
                l.statusAt(now), l.getLevel(), rsvp, access, l.getReplayLessonId(), l.replayAvailable(),
                "LOCKED".equals(access) ? null : l.getReplayUrl());
    }

    @Transactional(readOnly = true)
    public RecipeService.PageResult<LiveView> list(String status, Long classId, int page, Long uid) {
        Instant now = Instant.now();
        boolean ended = "ENDED".equals(status);
        List<Live> all = lives.findAllByOrderByStartsAtDesc().stream()
                .filter(l -> classId == null || classId.equals(l.getClassId()))
                .filter(l -> ended ? "ENDED".equals(l.statusAt(now)) && l.replayAvailable()
                        : !"CANCELED".equals(l.getStatus()) && now.isBefore(l.endsAt()))
                .sorted(ended ? Comparator.comparing(Live::getStartsAt).reversed() : Comparator.comparing(Live::getStartsAt))
                .toList();
        int size = 20, p = Math.max(page, 0);
        List<LiveView> items = all.stream().skip((long) p * size).limit(size).map(l -> view(l, uid)).toList();
        return new RecipeService.PageResult<>(items, p, size, all.size());
    }

    @Transactional(readOnly = true)
    public LiveView get(long id, Long uid) { return view(load(id), uid); }

    @Transactional
    public LiveView rsvp(long id, long uid) {
        Live l = load(id);
        Instant now = Instant.now();
        if ("CANCELED".equals(l.getStatus())) throw ApiException.conflict("취소된 라이브예요");
        if (!now.isBefore(l.endsAt())) throw ApiException.conflict("이미 끝난 라이브예요");
        if ("LOCKED".equals(access(l, uid))) throw lockedError();
        if (rsvps.findByLiveIdAndUserId(id, uid).isEmpty()) {
            if (l.getCapacity() != null && rsvps.countByLiveId(id) >= l.getCapacity()) throw V4.soldOut("참석 자리가 다 찼어요");
            Live.Rsvp r = new Live.Rsvp();
            r.setLiveId(id); r.setUserId(uid);
            rsvps.save(r);
        }
        return view(l, uid);
    }

    @Transactional
    public LiveView cancelRsvp(long id, long uid) {
        Live l = load(id);
        rsvps.findByLiveIdAndUserId(id, uid).ifPresent(r -> {
            if (r.isPaid()) throw ApiException.conflict("결제한 라이브는 참석 신청을 취소할 수 없어요. 환불은 고객센터로 문의해 주세요");
            rsvps.delete(r);
        });
        return view(l, uid);
    }

    /** 입장 링크. now는 테스트에서 시각을 바꿔 확인할 수 있게 받는다 */
    @Transactional
    public JoinView join(long id, long uid, Instant now) {
        Live l = load(id);
        if ("CANCELED".equals(l.getStatus())) throw ApiException.conflict("취소된 라이브예요");
        String access = access(l, uid);
        if ("LOCKED".equals(access)) throw lockedError();
        if (!now.isBefore(l.endsAt())) throw ApiException.conflict("라이브가 끝났어요. 다시 보기를 확인해 주세요");
        if (!"CREATOR".equals(access) && now.isBefore(l.opensAt()))
            throw V4.notReady("입장 링크는 시작 10분 전(" + l.opensAt().atZone(Months.KST).toLocalTime() + ")부터 열려요");
        if (!"CREATOR".equals(access)) {
            Live.Rsvp r = rsvps.findByLiveIdAndUserId(id, uid).orElseGet(() -> {
                Live.Rsvp n = new Live.Rsvp();
                n.setLiveId(id); n.setUserId(uid);
                return n;
            });
            boolean first = r.getAttendedAt() == null;
            if (first) r.setAttendedAt(now);
            rsvps.save(r);
            if (first && "MASTER".equals(access)) { // 클래스 풀 근거: 참석 1회 = 라이브 길이
                ClassWatch w = new ClassWatch();
                w.setUserId(uid); w.setClassId(l.getClassId() == null ? 0L : l.getClassId()); w.setCreatorId(l.getCreatorId());
                w.setMinutes(l.getMinutes()); w.setYm(Months.ym(now));
                watches.save(w);
            }
        }
        return new JoinView(l.getStreamUrl(), l.opensAt().toString(), l.endsAt().toString());
    }

    @Transactional(readOnly = true)
    public List<LiveView> mine(long uid) {
        return rsvps.findByUserIdOrderByRsvpAtDesc(uid).stream().map(r -> lives.findById(r.getLiveId()).orElse(null)).filter(Objects::nonNull)
                .sorted(Comparator.comparing(Live::getStartsAt).reversed()).map(l -> view(l, uid)).toList();
    }

    private static ApiException lockedError() {
        return new ApiException(org.springframework.http.HttpStatus.FORBIDDEN, "PLAN_REQUIRED", "라이브 1회 결제 또는 마스터 패스가 필요해요");
    }

    Live load(long id) { return lives.findById(id).orElseThrow(() -> ApiException.notFound("라이브")); }

    // ───────── 결제(LIVE) — PaymentService의 checkout·confirm·cancel에서 부른다 ─────────

    @Transactional(readOnly = true)
    public Quote quote(long uid, Long liveId) {
        if (liveId == null) throw ApiException.invalid("liveId가 필요해요");
        Live l = load(liveId);
        if ("CANCELED".equals(l.getStatus())) throw ApiException.conflict("취소된 라이브예요");
        if (!Instant.now().isBefore(l.endsAt())) throw ApiException.conflict("이미 끝난 라이브예요");
        if (l.getPriceKrw() <= 0) throw ApiException.invalid("무료 라이브는 결제 없이 참석 신청하면 돼요");
        String access = access(l, uid);
        if ("CREATOR".equals(access)) throw ApiException.invalid("내 라이브는 결제할 수 없어요");
        if (!"LOCKED".equals(access)) throw ApiException.conflict("이미 볼 수 있는 라이브예요");
        if (l.getCapacity() != null && rsvps.findByLiveIdAndUserId(liveId, uid).isEmpty() && rsvps.countByLiveId(liveId) >= l.getCapacity())
            throw V4.soldOut("참석 자리가 다 찼어요");
        return new Quote("라이브 · " + l.getTitle(), l.getPriceKrw());
    }

    @Transactional
    public Purchase fulfill(long uid, Long liveId, long expected, String externalId, String orderNo) {
        Quote q = quote(uid, liveId);
        if (q.amount() != expected) throw ApiException.conflict("그사이 라이브 가격이 바뀌었어요. 다시 결제해 주세요");
        Live l = load(liveId);
        var b = MoneyCalculator.consumer(q.amount(), "WEB_PG", policy.current());
        Purchase pu = new Purchase();
        pu.setUserId(uid); pu.setKind("LIVE"); pu.setChannel("WEB_PG");
        pu.setGross(b.gross()); pu.setVat(b.vat()); pu.setChannelFee(b.channelFee()); pu.setNet(b.net());
        pu.setExternalId(externalId == null ? "live-" + UUID.randomUUID() : externalId);
        pu.setPaidAt(Instant.now()); pu.setYm(Months.ym(pu.getPaidAt()));
        pu.setTargetId(liveId); pu.setPayeeId(l.getCreatorId()); pu.setPaymentOrderNo(orderNo);
        purchases.save(pu);
        long supply = b.gross() - b.vat();
        long share = MoneyCalculator.pct(b.net(), V4.LIVE_CREATOR_SHARE);
        ledger.txn("PURCHASE:" + pu.getId(), "라이브 판매(WEB_PG)")
                .debit("CASH", b.gross() - b.channelFee())
                .debit("CHANNEL_FEE", b.channelFee())
                .credit("VAT_PAYABLE", b.vat())
                .credit("CREATOR_PAYABLE:" + l.getCreatorId(), share)
                .credit("REVENUE:LIVE_FEE", supply - share)
                .post();
        earnings.save(new EarningLine(l.getCreatorId(), pu.getYm(), Stream.LIVE_SALE, share, false, "PURCHASE:" + pu.getId(),
                "라이브 판매 · " + l.getTitle() + " · 결제 " + b.gross() + "원 → 순매출 " + b.net() + "원 × 80%"));
        Live.Rsvp r = rsvps.findByLiveIdAndUserId(liveId, uid).orElseGet(() -> {
            Live.Rsvp n = new Live.Rsvp();
            n.setLiveId(liveId); n.setUserId(uid);
            return n;
        });
        r.setPaid(true); r.setPurchaseId(pu.getId());
        rsvps.save(r);
        return pu;
    }

    /** 결제 취소·환불: 원장 역분개(REFUND) + 크리에이터 몫 회수 + 결제 표시 해제 */
    @Transactional
    public void reverse(Purchase pu, String reason) {
        if (pu.isRefunded()) return;
        pu.setRefunded(true);
        pu.setRefundedAt(Instant.now());
        long supply = pu.getGross() - pu.getVat();
        long clawback = earnings.findByRef("PURCHASE:" + pu.getId()).stream().mapToLong(EarningLine::getAmount).sum();
        ledger.txn("REFUND:" + pu.getId(), "라이브 환불 · " + reason)
                .debit("VAT_PAYABLE", pu.getVat())
                .credit("CASH", pu.getGross() - pu.getChannelFee())
                .credit("CHANNEL_FEE", pu.getChannelFee())
                .debit("REFUND", supply - clawback)
                .debit("CREATOR_PAYABLE:" + pu.getPayeeId(), clawback)
                .post();
        if (clawback != 0)
            earnings.save(new EarningLine(pu.getPayeeId(), Months.currentYm(), Stream.LIVE_SALE, -clawback, true, "REFUND:" + pu.getId(), "라이브 환불 회수"));
        rsvps.findByLiveIdAndUserId(pu.getTargetId(), pu.getUserId()).ifPresent(r -> { r.setPaid(false); r.setPurchaseId(null); });
    }

    // ───────── 스튜디오 ─────────

    @Transactional(readOnly = true)
    public List<LiveView> studioList(long uid) { return lives.findByCreatorIdOrderByStartsAtDesc(uid).stream().map(l -> view(l, uid)).toList(); }

    @Transactional
    public LiveView save(long uid, Long id, LiveInput in) {
        if (in == null) throw ApiException.invalid("내용을 채워 주세요");
        Live l;
        if (id == null) {
            l = new Live();
            l.setCreatorId(uid);
        } else {
            l = owned(id, uid);
            if ("CANCELED".equals(l.getStatus())) throw ApiException.conflict("취소된 라이브는 고칠 수 없어요");
            if (!Instant.now().isBefore(l.getStartsAt())) throw ApiException.conflict("시작한 라이브는 고칠 수 없어요");
        }
        l.setTitle(V4.text(in.title(), "제목", 120));
        l.setSummary(V4.text(in.summary(), "소개", 1000));
        Instant starts = V4.instant(in.startsAt(), false, "시작 시각");
        if (!starts.isAfter(Instant.now())) throw ApiException.invalid("시작 시각은 지금보다 뒤여야 해요");
        if (starts.isAfter(Instant.now().plus(Duration.ofDays(365)))) throw ApiException.invalid("1년 안의 일정만 만들 수 있어요");
        l.setStartsAt(starts);
        if (in.minutes() == null || in.minutes() < 10 || in.minutes() > 480) throw ApiException.invalid("진행 시간은 10~480분이에요");
        l.setMinutes(in.minutes());
        long price = in.priceKrw() == null ? 0 : in.priceKrw();
        if (!V4.LIVE_PRICE_TIERS.contains(price)) throw ApiException.invalid("가격은 0·5,900·9,900·19,900·29,900원 중에서 골라 주세요");
        l.setPriceKrw(price);
        l.setIncludedInMaster(Boolean.TRUE.equals(in.includedInMaster()));
        if (in.capacity() != null && (in.capacity() < 1 || in.capacity() > 10_000)) throw ApiException.invalid("정원은 1~10,000명이에요");
        l.setCapacity(in.capacity());
        String level = in.level() == null ? "EASY" : in.level();
        if (!LEVELS.contains(level)) throw ApiException.invalid("난이도를 골라 주세요");
        l.setLevel(level);
        if (in.classId() != null) {
            ClassCourse c = classes.findById(in.classId()).filter(x -> uid == x.getCreatorId()).orElseThrow(() -> ApiException.notFound("내 클래스"));
            l.setClassId(c.getId());
        } else l.setClassId(null);
        l.setStreamUrl(V4.externalHttps(in.streamUrl(), "방송"));
        if (in.coverUploadId() != null && !in.coverUploadId().isBlank())
            l.setCoverUrl(storage.urlFor(storage.requireOwned(in.coverUploadId(), uid, "LIVE_COVER")));
        return view(lives.save(l), uid);
    }

    /** 취소: 참석자에게 알림. 돌려준 값 = 환불할 결제 주문번호(컨트롤러가 PaymentService.cancel로 환불) */
    @Transactional
    public List<String> cancel(long uid, long id) {
        Live l = owned(id, uid);
        if ("CANCELED".equals(l.getStatus())) return List.of();
        if (!Instant.now().isBefore(l.endsAt())) throw ApiException.conflict("끝난 라이브는 취소할 수 없어요");
        l.setStatus("CANCELED");
        List<String> refunds = new ArrayList<>();
        for (Live.Rsvp r : rsvps.findByLiveIdOrderByRsvpAtAsc(id)) {
            notifications.notify(r.getUserId(), "LIVE_CANCELED", "라이브가 취소됐어요", null,
                    r.isPaid() ? "'{title}' · 결제 금액은 전액 환불돼요" : "'{title}'", NotificationService.p("title", l.getTitle()), "/lives/" + id);
            if (r.isPaid() && r.getPurchaseId() != null)
                purchases.findById(r.getPurchaseId()).filter(p -> !p.isRefunded() && p.getPaymentOrderNo() != null).ifPresent(p -> refunds.add(p.getPaymentOrderNo()));
        }
        return refunds;
    }

    @Transactional
    public LiveView replay(long uid, long id, Long lessonId, String replayUrl) {
        Live l = owned(id, uid);
        if (!"ENDED".equals(l.statusAt(Instant.now()))) throw ApiException.conflict("끝난 라이브에만 다시 보기를 붙일 수 있어요");
        if (lessonId != null) {
            ClassLesson lesson = lessons.findById(lessonId).orElseThrow(() -> ApiException.notFound("강의"));
            classes.findById(lesson.getCourseId()).filter(c -> uid == c.getCreatorId()).orElseThrow(() -> ApiException.notFound("내 클래스 강의"));
            l.setReplayLessonId(lessonId);
            l.setReplayUrl(null);
        } else if (replayUrl != null && !replayUrl.isBlank()) {
            l.setReplayUrl(V4.externalHttps(replayUrl, "다시 보기"));
            l.setReplayLessonId(null);
        } else throw ApiException.invalid("강의 또는 다시 보기 주소를 넣어 주세요");
        for (Live.Rsvp r : rsvps.findByLiveIdOrderByRsvpAtAsc(id))
            notifications.notify(r.getUserId(), "LIVE_REPLAY", "다시 보기가 올라왔어요", null, "'{title}'", NotificationService.p("title", l.getTitle()), "/lives/" + id);
        return view(l, uid);
    }

    @Transactional(readOnly = true)
    public List<Attendee> attendees(long uid, long id, boolean master) {
        Live l = master ? load(id) : owned(id, uid);
        return rsvps.findByLiveIdOrderByRsvpAtAsc(l.getId()).stream().map(r -> new Attendee(
                new UserRef(r.getUserId(), users.findById(r.getUserId()).map(User::getDisplayName).orElse("알 수 없음")),
                r.getRsvpAt().toString(), r.isPaid())).toList();
    }

    @Transactional(readOnly = true)
    public List<LiveView> masterList() { return lives.findAllByOrderByStartsAtDesc().stream().map(l -> view(l, null)).toList(); }

    private Live owned(long id, long uid) {
        Live l = load(id);
        if (l.getCreatorId() != uid) throw ApiException.notFound("내 라이브");
        return l;
    }

    // ───────── 시작 30분 전 알림(스케줄러) ─────────

    /** 돌려준 값 = 보낸 알림 수 */
    @Transactional
    public int notifyStarting(Instant now) {
        int sent = 0;
        for (Live l : lives.startingBetween(now, now.plus(Duration.ofMinutes(30)))) {
            for (Live.Rsvp r : rsvps.findByLiveIdOrderByRsvpAtAsc(l.getId())) {
                notifications.notify(r.getUserId(), "LIVE_STARTING", "라이브가 곧 시작해요", null,
                        "'{title}' · {time} 시작, 10분 전부터 입장할 수 있어요", NotificationService.p("title", l.getTitle(), "time", l.getStartsAt().atZone(Months.KST).toLocalTime()), "/lives/" + l.getId());
                sent++;
            }
            l.setStartingNotifiedAt(now);
        }
        return sent;
    }
}
