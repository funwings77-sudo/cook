package com.sotdam.api.jobs;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.learning.LearningService;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.user.CreatorProfile;
import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 채용: 사업자 공고 작성 → 게시(공고 1건 ₩29,000 30일, 또는 채용 이용권 월 ₩99,000 = 무제한 + 상단 노출) → 지원 → 지원자 관리.
 * 매출은 플랫폼 100%(크리에이터 배분 없음). 매일 0시 10분 기간이 끝난 공고를 EXPIRED로.
 */
@Service
public class JobService {
    public static final List<String> ROLES = List.of("COOK", "PREP", "PASTRY", "BAKER", "BREWER", "SOMMELIER", "HALL", "INSTRUCTOR", "OTHER");
    public static final List<String> EMPLOYMENTS = List.of("FULL_TIME", "PART_TIME", "CONTRACT", "INTERN");
    public static final List<String> APP_STATUSES = List.of("SUBMITTED", "REVIEWING", "INTERVIEW", "REJECTED", "HIRED");

    public record Studio(long id, String name, String handle, String avatarUrl) {}
    public record JobView(long id, Studio studio, String title, String role, String employment, String region, String salaryText, String description,
                          List<String> requirements, List<String> benefits, String status, boolean featured, String createdAt, String openedAt,
                          String closesAt, Long applicationCount, Boolean appliedByMe) {}
    public record JobRef(long id, String title, Studio studio) {}
    public record ApplicationView(long id, JobRef job, LearningService.PublicUser applicant, String message, String portfolioUrl,
                                  List<LearningService.CertificateView> certificates, String status, String createdAt) {}
    public record Page<T>(List<T> items, int page, int size, long total) {}
    public record HiringStatus(String planActiveUntil, long openJobs, long singlePostPriceKrw, long planMonthlyKrw) {}
    public record JobInput(String title, String role, String employment, String region, String salaryText, String description,
                           List<String> requirements, List<String> benefits) {}

    private final Job.Repo jobs;
    private final Job.Applications applications;
    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final LearningService learning;
    private final NotificationService notifications;
    private final B2b.Guard guard;

    public JobService(Job.Repo jobs, Job.Applications applications, UserRepository users, CreatorProfileRepository profiles, LearningService learning,
                      NotificationService notifications, B2b.Guard guard) {
        this.jobs = jobs;
        this.applications = applications;
        this.users = users;
        this.profiles = profiles;
        this.learning = learning;
        this.notifications = notifications;
        this.guard = guard;
    }

    // ───── 공개 ─────

    @Transactional(readOnly = true)
    public Page<JobView> list(String q, String region, String role, String employment, int page, Long uid) {
        String query = q == null ? "" : q.trim().toLowerCase();
        List<Job> all = jobs.findByStatusAndHiddenFalse("OPEN").stream()
                .filter(j -> query.isEmpty() || (j.getTitle() + " " + j.getDescription() + " " + studioName(j.getStudioId())).toLowerCase().contains(query))
                .filter(j -> region == null || region.isBlank() || j.getRegion().contains(region.trim()))
                .filter(j -> role == null || role.isBlank() || j.getRole().equals(role))
                .filter(j -> employment == null || employment.isBlank() || j.getEmployment().equals(employment))
                .sorted(Comparator.comparing(Job::isFeatured).reversed()
                        .thenComparing(j -> j.getOpenedAt() == null ? Instant.EPOCH : j.getOpenedAt(), Comparator.reverseOrder()))
                .toList();
        int size = 20, p = Math.max(0, page);
        List<Job> slice = all.stream().skip((long) p * size).limit(size).toList();
        return new Page<>(slice.stream().map(j -> view(j, false, uid)).toList(), p, size, all.size());
    }

    @Transactional(readOnly = true)
    public JobView get(long id, Long uid) {
        Job j = jobs.findById(id).orElseThrow(() -> ApiException.notFound("공고"));
        boolean owner = uid != null && uid.equals(j.getStudioId());
        if (!owner && (j.isHidden() || "DRAFT".equals(j.getStatus()))) throw ApiException.notFound("공고");
        return view(j, owner, uid);
    }

    public record ApplyInput(String message, String portfolioUrl, List<String> certificateCodes) {}

    @Transactional
    public ApplicationView apply(long jobId, long uid, ApplyInput in) {
        Job j = jobs.findById(jobId).filter(x -> "OPEN".equals(x.getStatus()) && !x.isHidden()).orElseThrow(() -> ApiException.notFound("모집 중인 공고"));
        if (j.getStudioId() == uid) throw ApiException.invalid("내 공고에는 지원할 수 없어요");
        if (in.message() == null || in.message().isBlank() || in.message().length() > 3000) throw ApiException.invalid("지원 메시지를 1~3000자로 적어 주세요");
        if (in.portfolioUrl() != null && !in.portfolioUrl().isBlank() && (!in.portfolioUrl().startsWith("https://") || in.portfolioUrl().length() > 500))
            throw ApiException.invalid("포트폴리오 주소는 https:// 로 시작해야 해요");
        if (applications.findByJobIdAndUserId(jobId, uid).isPresent()) throw ApiException.conflict("이미 지원한 공고예요");
        List<String> codes = learning.ownedCodes(uid, in.certificateCodes());
        Job.Application a = new Job.Application();
        a.setJobId(jobId); a.setUserId(uid); a.setMessage(in.message().trim());
        a.setPortfolioUrl(in.portfolioUrl() == null || in.portfolioUrl().isBlank() ? null : in.portfolioUrl().trim());
        a.setCertificateCodes(String.join(",", codes));
        applications.save(a);
        String who = users.findById(uid).map(User::getDisplayName).orElse("지원자");
        notifications.notify(j.getStudioId(), "JOB_APPLICATION", "새 지원자가 있어요", null, "{who} · {title}", NotificationService.p("who", who, "title", j.getTitle()), "/studio/jobs/" + j.getId());
        return view(a, j);
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> myApplications(long uid) {
        return applications.findByUserIdOrderByIdDesc(uid).stream().map(a -> view(a, jobs.findById(a.getJobId()).orElse(null))).toList();
    }

    // ───── 스튜디오(사업자) ─────

    @Transactional(readOnly = true)
    public HiringStatus hiring(long uid) {
        guard.requireBusiness(uid);
        return new HiringStatus(guard.activeUntil(uid, "HIRING").map(Instant::toString).orElse(null), jobs.countByStudioIdAndStatus(uid, "OPEN"),
                B2b.JOB_POST_KRW, B2b.HIRING_PLAN_KRW);
    }

    @Transactional(readOnly = true)
    public List<JobView> studioJobs(long uid) {
        guard.requireBusiness(uid);
        return jobs.findByStudioIdOrderByIdDesc(uid).stream().map(j -> view(j, true, uid)).toList();
    }

    @Transactional
    public JobView save(long uid, Long id, JobInput in) {
        guard.requireBusiness(uid);
        validate(in);
        Job j = id == null ? new Job() : owned(id, uid);
        if (id == null) j.setStudioId(uid);
        j.setTitle(in.title().trim()); j.setRole(in.role()); j.setEmployment(in.employment()); j.setRegion(in.region().trim());
        j.setSalaryText(in.salaryText().trim()); j.setDescription(in.description().trim());
        j.setRequirements(clean(in.requirements())); j.setBenefits(clean(in.benefits()));
        return view(jobs.save(j), true, uid);
    }

    /** 채용 이용권이 있으면 바로 OPEN + 상단 노출, 없으면 402 PAYMENT_REQUIRED(→ checkout JOB_POST) */
    @Transactional
    public JobView publish(long id, long uid) {
        guard.requireBusiness(uid);
        Job j = owned(id, uid);
        if (j.isHidden()) throw ApiException.forbidden("신고 처리로 숨겨진 공고예요");
        if ("OPEN".equals(j.getStatus())) return view(j, true, uid);
        Instant until = guard.activeUntil(uid, "HIRING").orElseThrow(() ->
                new ApiException(HttpStatus.PAYMENT_REQUIRED, "PAYMENT_REQUIRED", "공고 1건 결제(₩29,000, 30일) 또는 채용 이용권이 필요해요"));
        open(j, until, true);
        return view(j, true, uid);
    }

    @Transactional
    public JobView close(long id, long uid) {
        guard.requireBusiness(uid);
        Job j = owned(id, uid);
        if ("OPEN".equals(j.getStatus())) j.setStatus("CLOSED");
        return view(j, true, uid);
    }

    @Transactional(readOnly = true)
    public List<ApplicationView> applicationsFor(long jobId, long uid) {
        guard.requireBusiness(uid);
        Job j = owned(jobId, uid);
        return applications.findByJobIdOrderByIdDesc(jobId).stream().map(a -> view(a, j)).toList();
    }

    @Transactional
    public ApplicationView setStatus(long applicationId, long uid, String status) {
        guard.requireBusiness(uid);
        if (status == null || !APP_STATUSES.contains(status)) throw ApiException.invalid("상태는 " + String.join("·", APP_STATUSES) + " 중 하나예요");
        Job.Application a = applications.findById(applicationId).orElseThrow(() -> ApiException.notFound("지원서"));
        Job j = owned(a.getJobId(), uid);
        if (!status.equals(a.getStatus())) {
            a.setStatus(status);
            notifications.notify(a.getUserId(), "APPLICATION_STATUS", "지원 상태가 바뀌었어요", null, "{title} · {status}", NotificationService.p("title", j.getTitle(), "status", statusName(status)), "/me/applications");
        }
        return view(a, j);
    }

    @Transactional(readOnly = true)
    public List<JobView> master() { return jobs.findAllByOrderByIdDesc().stream().map(j -> view(j, true, null)).toList(); }

    // ───── 결제 연동(PaymentService → B2bCheckout) ─────

    /** JOB_POST 결제 전 검사 */
    @Transactional(readOnly = true)
    public Job checkPayable(long jobId, long uid) {
        Job j = owned(jobId, uid);
        if (j.isHidden()) throw ApiException.forbidden("신고 처리로 숨겨진 공고예요");
        return j;
    }

    /** JOB_POST 결제 완료: 30일 게시(이미 게시 중이면 남은 기간 뒤로 30일 연장) */
    @Transactional
    public void openPaid(long jobId, long uid) {
        Job j = checkPayable(jobId, uid);
        Instant now = Instant.now();
        Instant base = "OPEN".equals(j.getStatus()) && j.getClosesAt() != null && j.getClosesAt().isAfter(now) ? j.getClosesAt() : now;
        open(j, base.plus(Duration.ofDays(B2b.JOB_POST_DAYS)), j.isFeatured() && "OPEN".equals(j.getStatus()));
    }

    /** JOB_POST 결제 취소: 공고 마감 */
    @Transactional
    public void closePaid(long jobId) { jobs.findById(jobId).filter(j -> "OPEN".equals(j.getStatus())).ifPresent(j -> j.setStatus("CLOSED")); }

    /** 채용 이용권 기간이 바뀌면 이용권으로 연(상단 노출) 공고의 마감일도 맞춘다. 기간이 끝났으면 마감 */
    @Transactional
    public void syncPlanJobs(long uid, Instant until) {
        Instant now = Instant.now();
        for (Job j : jobs.findByStudioIdAndStatus(uid, "OPEN")) {
            if (!j.isFeatured()) continue;
            if (until.isAfter(now)) j.setClosesAt(until);
            else { j.setStatus("CLOSED"); j.setFeatured(false); }
        }
    }

    @Scheduled(cron = "0 10 0 * * *", zone = "Asia/Seoul")
    public void scheduledExpiry() { expire(Instant.now()); }

    @Transactional
    public int expire(Instant now) {
        List<Job> due = jobs.dueToExpire(now);
        due.forEach(j -> { j.setStatus("EXPIRED"); j.setFeatured(false); });
        return due.size();
    }

    // ───── 내부 ─────

    private void open(Job j, Instant closesAt, boolean featured) {
        boolean wasOpen = "OPEN".equals(j.getStatus());
        j.setStatus("OPEN");
        j.setFeatured(featured);
        if (j.getOpenedAt() == null || !wasOpen) j.setOpenedAt(Instant.now());
        j.setClosesAt(closesAt);
    }

    private Job owned(long id, long uid) {
        Job j = jobs.findById(id).orElseThrow(() -> ApiException.notFound("공고"));
        if (j.getStudioId() != uid) throw ApiException.notFound("공고");
        return j;
    }

    private static void validate(JobInput in) {
        if (in == null) throw ApiException.invalid("공고 내용을 적어 주세요");
        if (in.title() == null || in.title().isBlank() || in.title().length() > 160) throw ApiException.invalid("공고 제목을 1~160자로 적어 주세요");
        if (in.role() == null || !ROLES.contains(in.role())) throw ApiException.invalid("직무를 골라 주세요");
        if (in.employment() == null || !EMPLOYMENTS.contains(in.employment())) throw ApiException.invalid("고용 형태를 골라 주세요");
        if (in.region() == null || in.region().isBlank() || in.region().length() > 80) throw ApiException.invalid("근무 지역을 적어 주세요");
        if (in.salaryText() == null || in.salaryText().isBlank() || in.salaryText().length() > 160) throw ApiException.invalid("급여를 적어 주세요(예: 월 280만 원, 협의)");
        if (in.description() == null || in.description().isBlank() || in.description().length() > 10_000) throw ApiException.invalid("하는 일을 1~10,000자로 적어 주세요");
        if (in.requirements() != null && in.requirements().size() > 30) throw ApiException.invalid("자격 요건은 30개까지예요");
        if (in.benefits() != null && in.benefits().size() > 30) throw ApiException.invalid("복리후생은 30개까지예요");
    }

    private static List<String> clean(List<String> l) {
        if (l == null) return new java.util.ArrayList<>();
        return new java.util.ArrayList<>(l.stream().filter(x -> x != null && !x.isBlank()).map(x -> x.trim().length() > 200 ? x.trim().substring(0, 200) : x.trim()).toList());
    }

    private static String statusName(String s) {
        return Map.of("SUBMITTED", "지원 완료", "REVIEWING", "검토 중", "INTERVIEW", "면접 안내", "REJECTED", "이번에는 함께하지 못해요", "HIRED", "합격")
                .getOrDefault(s, s);
    }

    private String studioName(long studioId) { return users.findById(studioId).map(User::getDisplayName).orElse("사업자"); }

    Studio studio(long studioId) {
        String handle = profiles.findById(studioId).map(CreatorProfile::getHandle).orElse(null);
        return new Studio(studioId, studioName(studioId), handle == null ? "" : handle, null);
    }

    JobView view(Job j, boolean owner, Long uid) {
        Boolean applied = uid == null ? null : applications.findByJobIdAndUserId(j.getId(), uid).isPresent();
        return new JobView(j.getId(), studio(j.getStudioId()), j.getTitle(), j.getRole(), j.getEmployment(), j.getRegion(), j.getSalaryText(),
                j.getDescription(), j.getRequirements(), j.getBenefits(), j.getStatus(), j.isFeatured(), j.getCreatedAt().toString(),
                j.getOpenedAt() == null ? null : j.getOpenedAt().toString(), j.getClosesAt() == null ? null : j.getClosesAt().toString(),
                owner ? applications.countByJobId(j.getId()) : null, applied);
    }

    ApplicationView view(Job.Application a, Job j) {
        String name = users.findById(a.getUserId()).map(User::getDisplayName).orElse("지원자");
        List<String> codes = a.getCertificateCodes() == null || a.getCertificateCodes().isBlank() ? List.of() : Arrays.asList(a.getCertificateCodes().split(","));
        JobRef ref = j == null ? new JobRef(a.getJobId(), "", null) : new JobRef(j.getId(), j.getTitle(), studio(j.getStudioId()));
        return new ApplicationView(a.getId(), ref, new LearningService.PublicUser(a.getUserId(), name), a.getMessage(), a.getPortfolioUrl(),
                learning.byCodes(codes), a.getStatus(), a.getCreatedAt().toString());
    }
}
