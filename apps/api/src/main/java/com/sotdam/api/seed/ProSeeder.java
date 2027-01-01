package com.sotdam.api.seed;

import com.sotdam.api.ads.AdImpression;
import com.sotdam.api.ads.AdRepos;
import com.sotdam.api.ads.Campaign;
import com.sotdam.api.b2b.B2b;
import com.sotdam.api.b2b.B2bCheckout;
import com.sotdam.api.commerce.CommerceRepos;
import com.sotdam.api.commerce.CommerceService;
import com.sotdam.api.commerce.Product;
import com.sotdam.api.common.Months;
import com.sotdam.api.course.ClassCourse;
import com.sotdam.api.course.ClassCourseRepository;
import com.sotdam.api.course.ClassLesson;
import com.sotdam.api.ferment.BatchController;
import com.sotdam.api.ferment.FermentBatch;
import com.sotdam.api.jobs.Job;
import com.sotdam.api.learning.Learning;
import com.sotdam.api.partner.ApiKeyService;
import com.sotdam.api.team.Team;
import com.sotdam.api.team.TeamService;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * v3 B3 시드: 발효 배치(스타터·막걸리) · 칼질 클래스 과제 + 채점 대기 제출 · 채용 공고 2건(1건 상단 노출) · 팀 이용권(5석, free@ 팀원)
 * · 데이터 API 키(개발용 고정 키) · 캠페인 노출→클릭→주문 기여 1건. 이미 팀이 있으면 건너뛴다(멱등).
 */
@Component
@Order(40)
@ConditionalOnProperty(name = "sotdam.seed.enabled", havingValue = "true")
public class ProSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(ProSeeder.class);
    /** 개발용 데이터 API 키(business@sotdam.dev). 운영 시드에는 쓰지 않는다 */
    public static final String DEV_API_KEY = "sd_live_DEVbusinessSeedKey0000000000000000";
    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 'I', 'H', 'D', 'R', 0, 0, 0, 1};

    private final UserRepository users;
    private final BatchController.Repo batches;
    private final ClassCourseRepository classes;
    private final ClassLesson.Repo lessons;
    private final Learning.SubmissionRepo submissions;
    private final StorageService storage;
    private final Job.Repo jobs;
    private final Team.Repo teams;
    private final Team.Members members;
    private final TeamService teamService;
    private final B2bCheckout b2b;
    private final ApiKeyService apiKeys;
    private final AdRepos.Campaigns campaigns;
    private final AdRepos.Impressions impressions;
    private final CommerceRepos.Products products;
    private final CommerceService commerce;

    public ProSeeder(UserRepository users, BatchController.Repo batches, ClassCourseRepository classes, ClassLesson.Repo lessons,
                     Learning.SubmissionRepo submissions, StorageService storage, Job.Repo jobs, Team.Repo teams, Team.Members members,
                     TeamService teamService, B2bCheckout b2b, ApiKeyService apiKeys, AdRepos.Campaigns campaigns, AdRepos.Impressions impressions,
                     CommerceRepos.Products products, CommerceService commerce) {
        this.users = users;
        this.batches = batches;
        this.classes = classes;
        this.lessons = lessons;
        this.submissions = submissions;
        this.storage = storage;
        this.jobs = jobs;
        this.teams = teams;
        this.members = members;
        this.teamService = teamService;
        this.b2b = b2b;
        this.apiKeys = apiKeys;
        this.campaigns = campaigns;
        this.impressions = impressions;
        this.products = products;
        this.commerce = commerce;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        User member = users.findByEmailIgnoreCase("user@sotdam.dev").orElse(null);
        User free = users.findByEmailIgnoreCase("free@sotdam.dev").orElse(null);
        User biz = users.findByEmailIgnoreCase("business@sotdam.dev").orElse(null);
        if (member == null || free == null || biz == null) return;
        if (teams.findByOwnerId(biz.getId()).isPresent()) return;

        seedBatches(member);
        seedAssignment(free);
        seedJobs(biz);

        // 팀 이용권 5석 × 1개월(결제 기록·원장 포함) + free@ 팀원
        long gross = B2b.teamSeatsGross(5, 1);
        Team team = teamService.applySeats(biz.getId(), 5, 1);
        var pu = b2b.record(biz.getId(), "TEAM_SEATS", gross, "seed-team-seats", team.getId(), "TEAM", "M1", true, "솥담 팀 이용권 5석 × 1개월(시드)");
        pu.setPaymentOrderNo(null);
        Team.Member m = new Team.Member();
        m.setTeamId(team.getId()); m.setEmail(free.getEmail()); m.setUserId(free.getId()); m.setStatus("ACTIVE"); m.setJoinedAt(Instant.now());
        members.save(m);

        apiKeys.seedKey(biz.getId(), "개발용 키", DEV_API_KEY);
        seedCampaignChain(free);
        log.info("v3 B3 시드 완료: 발효 배치 2 · 과제 1 · 채용 공고 2 · 팀 5석 · API 키 1 · 캠페인 기여 1");
    }

    private void seedBatches(User u) {
        Instant now = Instant.now();
        FermentBatch starter = new FermentBatch();
        starter.setUserId(u.getId()); starter.setName("우리집 사워도우 발효종"); starter.setKind("SOURDOUGH_STARTER"); starter.setStatus("ACTIVE");
        starter.setStartedAt(now.minus(Duration.ofDays(5))); starter.setFeedEveryHours(12);
        starter.setNextFeedAt(now.plus(Duration.ofHours(3)));
        List<FermentBatch.Log> sl = new ArrayList<>();
        for (int d = 4; d >= 1; d--) sl.add(new FermentBatch.Log(now.minus(Duration.ofDays(d)).toString(), 24.0, null, "먹이 주기 · 밀가루 50g · 물 50g", null, null, "FEED"));
        sl.add(new FermentBatch.Log(now.minus(Duration.ofHours(9)).toString(), 25.0, null, "4시간 만에 두 배로 부풀었어요", null, null, "LOG"));
        starter.logs(sl);
        starter.timeline(List.of());
        batches.save(starter);

        FermentBatch mak = new FermentBatch();
        mak.setUserId(u.getId()); mak.setName("첫 단양주 막걸리"); mak.setKind("MAKGEOLLI"); mak.setStatus("ACTIVE");
        Instant start = now.minus(Duration.ofDays(4));
        mak.setStartedAt(start); mak.setOg(1.080); mak.setTargetFg(1.000);
        mak.logs(new ArrayList<>(List.of(
                new FermentBatch.Log(start.plus(Duration.ofHours(1)).toString(), 24.0, 1.080, "쌀·누룩·물 섞음", 6.0, null, "LOG"),
                new FermentBatch.Log(start.plus(Duration.ofDays(1)).toString(), 26.0, 1.062, "보글보글 소리가 나요", 4.6, null, "LOG"),
                new FermentBatch.Log(start.plus(Duration.ofDays(2)).toString(), 25.5, 1.045, null, 4.2, null, "LOG"),
                new FermentBatch.Log(start.plus(Duration.ofDays(3)).toString(), 24.5, 1.030, "단맛이 줄고 술 향이 나요", 4.0, null, "LOG"))));
        mak.timeline(new ArrayList<>(List.of(
                new FermentBatch.TimelineItem(start.toString(), "재료를 섞고 면보를 덮어요", true, true),
                new FermentBatch.TimelineItem(start.plus(Duration.ofDays(1)).toString(), "하루 두 번 저어 줘요", true, true),
                new FermentBatch.TimelineItem(start.plus(Duration.ofDays(7)).toString(), "걸러서 병에 담아요", false, null))));
        batches.save(mak);
    }

    private void seedAssignment(User student) {
        ClassCourse knife = classes.findByActiveTrueOrderByIdDesc().stream().filter(c -> c.getTitle().startsWith("기초 칼질")).findFirst().orElse(null);
        if (knife == null) return;
        List<ClassLesson> ls = lessons.findByCourseIdOrderByOrdAscIdAsc(knife.getId());
        if (ls.size() < 2) return;
        ClassLesson second = ls.get(1);
        second.setAssignment("오이 1개를 2mm 두께로 채 썰어 접시에 펼쳐 놓고 위에서 사진을 찍어 올려 주세요. 칼 잡은 손도 함께 보이면 좋아요.");
        lessons.save(second);
        var file = storage.store(student.getId(), false, "ASSIGNMENT", new BytesFile("assignment.png", PNG));
        Learning.Submission s = new Learning.Submission();
        s.setClassId(knife.getId()); s.setLessonId(second.getId()); s.setUserId(student.getId()); s.setCreatorId(knife.getCreatorId());
        s.setPhotoFileId(file.id()); s.setNote("처음이라 두께가 고르지 않아요"); s.setStatus("PENDING");
        submissions.save(s);
    }

    private void seedJobs(User biz) {
        Instant now = Instant.now();
        Job a = new Job();
        a.setStudioId(biz.getId()); a.setTitle("양조 보조(막걸리·약주)"); a.setRole("BREWER"); a.setEmployment("FULL_TIME"); a.setRegion("경기 양평");
        a.setSalaryText("월 260만 원부터(경력에 따라 협의)"); a.setDescription("고두밥 찌기, 누룩 섞기, 발효실 온도 기록, 병입을 함께해요. 처음이어도 차근차근 알려 드려요.");
        a.setRequirements(new ArrayList<>(List.of("주 5일 근무 가능", "무거운 쌀 포대를 들 수 있어요(20kg)")));
        a.setBenefits(new ArrayList<>(List.of("점심 제공", "양조 교육 지원", "4대 보험")));
        a.setStatus("OPEN"); a.setFeatured(true); a.setOpenedAt(now.minus(Duration.ofDays(2))); a.setClosesAt(now.plus(Duration.ofDays(28)));
        jobs.save(a);
        Job b = new Job();
        b.setStudioId(biz.getId()); b.setTitle("주말 체험 강사(술 빚기 체험)"); b.setRole("INSTRUCTOR"); b.setEmployment("PART_TIME"); b.setRegion("경기 양평");
        b.setSalaryText("시급 15,000원"); b.setDescription("주말 오전 양조장 체험(2시간)에서 손님에게 막걸리 빚기를 쉽게 안내해요.");
        b.setRequirements(new ArrayList<>(List.of("주말 근무 가능", "사람 앞에서 설명하는 걸 좋아해요")));
        b.setBenefits(new ArrayList<>(List.of("체험 막걸리 제공")));
        b.setStatus("OPEN"); b.setFeatured(false); b.setOpenedAt(now.minus(Duration.ofDays(1))); b.setClosesAt(now.plus(Duration.ofDays(29)));
        jobs.save(b);
    }

    /** 누룩 캠페인 노출(어제, 1일이면 이번 달 첫 순간) → 클릭 → 누룩 2개 주문(같은 사용자, 7일 안) */
    private void seedCampaignChain(User u) {
        Campaign c = campaigns.findByStatusAndPlacement("ACTIVE", "FEED").stream()
                .filter(x -> x.getLandingProductId() != null).min(java.util.Comparator.comparing(Campaign::getId)).orElse(null);
        if (c == null) return;
        Product p = products.findById(c.getLandingProductId()).orElse(null);
        if (p == null || p.isAdultOnly() || p.getStock() < 2) return;
        Instant now = Instant.now(), served = Months.agoThisMonth(now, Duration.ofDays(1));
        Instant clicked = served.plus(Duration.ofMinutes(1)).isBefore(now) ? served.plus(Duration.ofMinutes(1)) : served;
        AdImpression imp = new AdImpression();
        imp.setId(UUID.randomUUID().toString()); imp.setCampaignId(c.getId()); imp.setUserId(u.getId()); imp.setDeviceKey("u" + u.getId());
        imp.setServedAt(served); imp.setServedDate(served.atZone(Months.KST).toLocalDate()); imp.setYm(Months.ym(served));
        imp.setCost(8); imp.setClicked(true); imp.setClickedAt(clicked); imp.setClickUserId(u.getId());
        impressions.save(imp);
        c.setImpressions(c.getImpressions() + 1); c.setClicks(c.getClicks() + 1); c.setSpent(c.getSpent() + 8);
        commerce.order(u.getId(), List.of(new CommerceService.Item(p.getId(), 2)), null);
    }

    /** 시드용 메모리 파일(업로드와 같은 검사·저장 경로를 탄다) */
    static final class BytesFile implements MultipartFile {
        private final String name;
        private final byte[] bytes;
        BytesFile(String name, byte[] bytes) { this.name = name; this.bytes = bytes; }
        @Override public String getName() { return "file"; }
        @Override public String getOriginalFilename() { return name; }
        @Override public String getContentType() { return "image/png"; }
        @Override public boolean isEmpty() { return bytes.length == 0; }
        @Override public long getSize() { return bytes.length; }
        @Override public byte[] getBytes() { return bytes.clone(); }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(bytes); }
        @Override public void transferTo(File dest) throws IOException { Files.write(dest.toPath(), bytes); }
    }
}
