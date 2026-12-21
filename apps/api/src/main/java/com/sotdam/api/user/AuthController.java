package com.sotdam.api.user;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.security.JwtService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final JwtEncoder jwtEncoder;
    private final UserViews views;

    public AuthController(UserRepository users, CreatorProfileRepository profiles, PasswordEncoder encoder, JwtService jwt,
                          JwtEncoder jwtEncoder, UserViews views) {
        this.users = users;
        this.profiles = profiles;
        this.encoder = encoder;
        this.jwt = jwt;
        this.jwtEncoder = jwtEncoder;
        this.views = views;
    }

    public record SignupBody(@Email @NotBlank String email, @NotBlank @Size(min = 8, max = 64) String password,
                             @NotBlank @Size(max = 40) String displayName, String asRole,
                             /** 만 14세 이상 확인(「개인정보 보호법」 제22조의2: 만 14세 미만은 법정대리인 동의가 필요해 가입을 받지 않는다) */
                             Boolean over14) {}

    public static final String UNDER_14 = "만 14세 이상만 가입할 수 있어요";

    public record LoginBody(@NotBlank String email, @NotBlank String password) {}

    public record AuthResponse(String accessToken, UserViews.UserView user) {}

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public AuthResponse signup(@Valid @RequestBody SignupBody b) {
        if (!Boolean.TRUE.equals(b.over14())) throw ApiException.invalid(UNDER_14);
        if (users.findByEmailIgnoreCase(b.email()).isPresent()) throw ApiException.conflict("이미 가입한 이메일이에요");
        List<String> roles = new ArrayList<>(List.of(Role.USER.name()));
        if ("CREATOR".equals(b.asRole())) roles.add(Role.CREATOR.name());
        if ("BUSINESS".equals(b.asRole())) roles.add(Role.BUSINESS.name());
        User u = new User();
        u.setEmail(b.email().trim().toLowerCase());
        u.setPasswordHash(encoder.encode(b.password()));
        u.setDisplayName(b.displayName().trim());
        u.setRoleList(roles);
        u.setAgeConfirmedAt(java.time.Instant.now());
        users.save(u);
        if (b.asRole() != null && roles.size() > 1) {
            CreatorProfile p = new CreatorProfile();
            p.setUserId(u.getId());
            p.setHandle("c" + u.getId());
            p.setKind("BUSINESS".equals(b.asRole()) ? "BUSINESS" : "INDIVIDUAL");
            profiles.save(p);
        }
        return new AuthResponse(jwt.issue(jwtEncoder, u), views.of(u));
    }

    @PostMapping("/login")
    @Transactional(readOnly = true)
    public AuthResponse login(@Valid @RequestBody LoginBody b) {
        User u = users.findByEmailIgnoreCase(b.email().trim())
                .filter(x -> encoder.matches(b.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "이메일이나 비밀번호가 맞지 않아요"));
        if (u.isSuspended()) throw ApiException.forbidden("이용이 정지된 계정이에요. 고객센터에 문의해 주세요");
        return new AuthResponse(jwt.issue(jwtEncoder, u), views.of(u));
    }
}
