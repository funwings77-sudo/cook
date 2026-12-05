package com.sotdam.api.team;

import com.sotdam.api.security.CurrentUser;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** 팀 이용권: 사업자 스튜디오(좌석·초대·내보내기) · 직원(내 팀·초대 수락) */
@RestController
@RequestMapping("/api/v1")
public class TeamController {
    private final TeamService teams;

    public TeamController(TeamService teams) { this.teams = teams; }

    @GetMapping("/studio/team")
    public TeamService.TeamView team() { return teams.studioTeam(CurrentUser.id()); }

    public record InviteBody(String email) {}

    @PostMapping("/studio/team/members")
    public TeamService.TeamView invite(@RequestBody InviteBody b) { return teams.invite(CurrentUser.id(), b.email()); }

    @DeleteMapping("/studio/team/members/{memberId}")
    public TeamService.TeamView remove(@PathVariable long memberId) { return teams.remove(CurrentUser.id(), memberId); }

    /** 팀이 없으면 JSON null */
    @GetMapping("/me/team")
    public ResponseEntity<?> mine() {
        TeamService.MyTeam t = teams.mine(CurrentUser.id());
        if (t == null) return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body("null");
        return ResponseEntity.ok(t);
    }

    @PostMapping("/me/team/accept")
    public ResponseEntity<Void> accept() {
        teams.accept(CurrentUser.id());
        return ResponseEntity.noContent().build();
    }
}
