package com.sotdam.api.team;

import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** 팀 이용권 권한: 초대를 수락한(ACTIVE) 팀원이고 팀 이용권 기간 안이면 마스터 패스 포함 클래스를 볼 수 있다(access=TEAM). */
@Component
@Transactional(readOnly = true)
public class TeamAccess {
    private final Team.Repo teams;
    private final Team.Members members;

    public TeamAccess(Team.Repo teams, Team.Members members) {
        this.teams = teams;
        this.members = members;
    }

    public Optional<Team> activeTeamOf(Long userId) {
        if (userId == null) return Optional.empty();
        Instant now = Instant.now();
        for (Team.Member m : members.findByUserIdAndStatus(userId, "ACTIVE")) {
            Optional<Team> t = teams.findById(m.getTeamId()).filter(x -> x.active(now));
            if (t.isPresent()) return t;
        }
        return Optional.empty();
    }

    public boolean hasTeamAccess(Long userId) { return activeTeamOf(userId).isPresent(); }
}
