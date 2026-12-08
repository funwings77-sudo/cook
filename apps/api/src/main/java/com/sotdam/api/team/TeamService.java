package com.sotdam.api.team;

import com.sotdam.api.b2b.B2b;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Months;
import com.sotdam.api.learning.Learning;
import com.sotdam.api.notify.NotificationService;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 팀 이용권(사업자 직원 교육): 좌석 결제(TEAM_SEATS) → 이메일로 초대(가입자면 TEAM_INVITE 알림) → 직원이 수락 → 마스터 패스 포함 클래스 이용(access=TEAM).
 * 결제를 다시 하면 남은 기간 뒤로 이어 붙이고 좌석 수는 새로 고른 값으로 바뀐다(이미 초대한 인원보다 적게는 못 줄임).
 */
@Service
public class TeamService {
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    public record MemberView(long id, String email, Long userId, String displayName, String status, String joinedAt,
                             long completedLessons, long certificates, String lastActiveAt) {}
    public record TeamView(int seats, int used, String expiresAt, long pricePerSeatMonthlyKrw, List<MemberView> members) {}
    public record MyTeam(String studio, String expiresAt, String status) {}

    private final Team.Repo teams;
    private final Team.Members members;
    private final Team.Watches watches;
    private final UserRepository users;
    private final NotificationService notifications;
    private final B2b.Guard guard;
    private final Learning.ProgressRepo progress;
    private final Learning.CertificateRepo certificates;

    public TeamService(Team.Repo teams, Team.Members members, Team.Watches watches, UserRepository users, NotificationService notifications,
                       B2b.Guard guard, Learning.ProgressRepo progress, Learning.CertificateRepo certificates) {
        this.teams = teams;
        this.members = members;
        this.watches = watches;
        this.users = users;
        this.notifications = notifications;
        this.guard = guard;
        this.progress = progress;
        this.certificates = certificates;
    }

    @Transactional(readOnly = true)
    public TeamView studioTeam(long ownerId) {
        guard.requireBusiness(ownerId);
        return teams.findByOwnerId(ownerId).map(this::view).orElse(new TeamView(0, 0, null, B2b.SEAT_MONTHLY_KRW, List.of()));
    }

    @Transactional
    public TeamView invite(long ownerId, String rawEmail) {
        guard.requireBusiness(ownerId);
        Team t = teams.findByOwnerId(ownerId).filter(x -> x.active(Instant.now()))
                .orElseThrow(() -> new ApiException(org.springframework.http.HttpStatus.PAYMENT_REQUIRED, "PAYMENT_REQUIRED", "팀 이용권을 먼저 구매해 주세요"));
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase();
        if (!EMAIL.matcher(email).matches() || email.length() > 200) throw ApiException.invalid("이메일 주소를 확인해 주세요");
        if (members.findByTeamIdAndEmailIgnoreCase(t.getId(), email).isPresent()) throw ApiException.conflict("이미 초대한 사람이에요");
        if (members.countByTeamId(t.getId()) >= t.getSeats()) throw ApiException.conflict("좌석 " + t.getSeats() + "석이 모두 찼어요. 좌석을 늘리거나 멤버를 빼 주세요");
        User invitee = users.findByEmailIgnoreCase(email).orElse(null);
        if (invitee != null && invitee.getId() == ownerId) throw ApiException.invalid("나 자신은 초대할 수 없어요");
        Team.Member m = new Team.Member();
        m.setTeamId(t.getId()); m.setEmail(email); m.setStatus("INVITED"); m.setUserId(invitee == null ? null : invitee.getId());
        members.save(m);
        if (invitee != null) {
            String studio = users.findById(ownerId).map(User::getDisplayName).orElse("사업자");
            notifications.notify(invitee.getId(), "TEAM_INVITE", "{studio} 팀에 초대됐어요", NotificationService.p("studio", studio), "수락하면 마스터 패스 클래스를 함께 들을 수 있어요", null, "/me/team");
        }
        return view(t);
    }

    @Transactional
    public TeamView remove(long ownerId, long memberId) {
        guard.requireBusiness(ownerId);
        Team t = teams.findByOwnerId(ownerId).orElseThrow(() -> ApiException.notFound("팀"));
        Team.Member m = members.findById(memberId).filter(x -> x.getTeamId().equals(t.getId())).orElseThrow(() -> ApiException.notFound("멤버"));
        members.delete(m);
        members.flush();
        return view(t);
    }

    /** 내가 속한(또는 초대받은) 팀. 없으면 null */
    @Transactional(readOnly = true)
    public MyTeam mine(long uid) {
        Instant now = Instant.now();
        User me = users.findById(uid).orElseThrow(ApiException::unauthorized);
        for (String status : List.of("ACTIVE", "INVITED")) {
            List<Team.Member> list = new java.util.ArrayList<>(members.findByUserIdAndStatus(uid, status));
            if ("INVITED".equals(status)) list.addAll(members.findByEmailIgnoreCaseAndStatus(me.getEmail(), status));
            for (Team.Member m : list) {
                Team t = teams.findById(m.getTeamId()).filter(x -> x.active(now)).orElse(null);
                if (t != null) return new MyTeam(users.findById(t.getOwnerId()).map(User::getDisplayName).orElse("사업자"), t.getExpiresAt().toString(), status);
            }
        }
        return null;
    }

    @Transactional
    public void accept(long uid) {
        User me = users.findById(uid).orElseThrow(ApiException::unauthorized);
        Instant now = Instant.now();
        List<Team.Member> invites = new java.util.ArrayList<>(members.findByUserIdAndStatus(uid, "INVITED"));
        invites.addAll(members.findByEmailIgnoreCaseAndStatus(me.getEmail(), "INVITED"));
        Team.Member m = invites.stream().filter(x -> teams.findById(x.getTeamId()).map(t -> t.active(now)).orElse(false))
                .max(java.util.Comparator.comparing(Team.Member::getId)).orElseThrow(() -> ApiException.notFound("팀 초대"));
        m.setUserId(uid); m.setStatus("ACTIVE"); m.setJoinedAt(now);
    }

    // ───── 결제 연동 ─────

    @Transactional(readOnly = true)
    public void checkSeats(long ownerId, int seats) {
        teams.findByOwnerId(ownerId).ifPresent(t -> {
            long used = members.countByTeamId(t.getId());
            if (seats < used) throw ApiException.invalid("이미 " + used + "명을 초대했어요. 좌석을 그보다 적게 줄일 수 없어요");
        });
    }

    /** TEAM_SEATS 결제 완료: 팀을 만들거나 기간을 이어 붙이고 좌석 수를 바꾼다 */
    @Transactional
    public Team applySeats(long ownerId, int seats, int months) {
        Team t = teams.findByOwnerId(ownerId).orElseGet(() -> { Team n = new Team(); n.setOwnerId(ownerId); return n; });
        Instant now = Instant.now();
        Instant base = t.getExpiresAt() != null && t.getExpiresAt().isAfter(now) ? t.getExpiresAt() : now;
        t.setExpiresAt(base.atZone(Months.KST).plusMonths(months).toInstant());
        t.setSeats(seats);
        return teams.save(t);
    }

    /** TEAM_SEATS 결제 취소: 그 결제로 늘어난 기간을 되돌린다 */
    @Transactional
    public void revokeSeats(long ownerId, int months) {
        teams.findByOwnerId(ownerId).ifPresent(t -> {
            Instant back = t.getExpiresAt().atZone(Months.KST).minusMonths(months).toInstant();
            Instant now = Instant.now();
            t.setExpiresAt(back.isAfter(now) ? back : now);
        });
    }

    private TeamView view(Team t) {
        List<MemberView> list = members.findByTeamIdOrderByIdAsc(t.getId()).stream().map(m -> {
            User u = m.getUserId() == null ? null : users.findById(m.getUserId()).orElse(null);
            long done = u == null ? 0 : progress.countByUserId(u.getId());
            long certs = u == null ? 0 : certificates.countByUserId(u.getId());
            Instant last = null;
            if (u != null) {
                Instant a = progress.lastAt(u.getId()), b = watches.lastAt(u.getId());
                last = a == null ? b : b == null ? a : (a.isAfter(b) ? a : b);
            }
            return new MemberView(m.getId(), m.getEmail(), m.getUserId(), u == null ? null : u.getDisplayName(), m.getStatus(),
                    m.getJoinedAt() == null ? null : m.getJoinedAt().toString(), done, certs, last == null ? null : last.toString());
        }).toList();
        return new TeamView(t.getSeats(), list.size(), t.getExpiresAt() == null ? null : t.getExpiresAt().toString(), B2b.SEAT_MONTHLY_KRW, list);
    }

    /** 마스터 요약용 */
    @Transactional(readOnly = true)
    public long activeTeams() { return teams.countActive(Instant.now()); }
}
