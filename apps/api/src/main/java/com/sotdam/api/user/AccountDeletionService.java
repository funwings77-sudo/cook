package com.sotdam.api.user;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.security.RevokedUsers;
import com.sotdam.api.upload.StorageService;
import com.sotdam.api.user.oauth.SocialAccountRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 회원 탈퇴 (개인정보처리방침 3 · 5항).
 * <ul>
 *   <li>지운다: 이메일 · 닉네임 · 생년월일 · 소셜 로그인 연결 · 기기 알림 토큰 · 알림 · 냉장고 · 장보기 · 식단 · 저장 · 모음 · 메모 · 개인(비공개) 레시피
 *       · 비공개 요리 기록 · 양조 재고 · 시음 기록 · 발효 기록 · 강의 진도 · 좋아요 · 팔로우 · AI 사용 기록 · 비공개 파일(가져오기 사진 등)</li>
 *   <li>비운다: 체험단 배송 정보 · 결제 수단 열쇠(정기 결제는 멈춤) · 크리에이터 소개 · 정산 계좌</li>
 *   <li>남긴다(익명): 공개한 레시피 · 글 · 후기는 '탈퇴한 회원'으로 · 결제 · 주문 · 정산 기록은 전자상거래법에 따라 5년</li>
 * </ul>
 * 사용자 줄은 지우지 않는다: 결제 · 정산 · 공개 글이 이 id 를 가리킨다. 지운 뒤 남는 것은 id · 가입일 · 탈퇴일뿐이다.
 * 이미 받은 로그인 토큰은 {@link RevokedUsers} 가 바로 막는다.
 */
@Service
public class AccountDeletionService {
    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);
    public static final String CONFIRM_TEXT = "탈퇴";
    public static final String CONFIRM_TEXT_ANY = "DELETE";
    public static final String DELETED_NAME = "탈퇴한 회원";
    /** 남이 볼 수 없는 파일만 지운다(공개 레시피 · 후기 사진은 공개 글과 함께 남는다) */
    private static final List<String> PRIVATE_FILES = List.of("IMPORT_IMAGE", "TASTING", "BATCH_PHOTO", "AVATAR");

    private final UserRepository users;
    private final SocialAccountRepository social;
    private final PasswordEncoder encoder;
    private final JdbcTemplate jdbc;
    private final StorageService storage;
    private final RevokedUsers revoked;

    public AccountDeletionService(UserRepository users, SocialAccountRepository social, PasswordEncoder encoder, JdbcTemplate jdbc,
                                  StorageService storage, RevokedUsers revoked) {
        this.users = users;
        this.social = social;
        this.encoder = encoder;
        this.jdbc = jdbc;
        this.storage = storage;
        this.revoked = revoked;
    }

    /** 소셜로만 가입한 계정은 비밀번호를 모른다 → '탈퇴'를 적어 확인. 이메일로 가입한 계정은 비밀번호로 확인 */
    public boolean needsPassword(long uid) { return social.findByUserId(uid).isEmpty(); }

    @Transactional
    public void delete(long uid, String password, String confirm) {
        User u = users.findById(uid).orElseThrow(ApiException::unauthorized);
        if (u.getDeletedAt() != null) throw ApiException.unauthorized();
        if (u.has(Role.ADMIN) || u.has(Role.SUPER_MASTER))
            throw ApiException.conflict("관리자 계정은 탈퇴할 수 없어요. 다른 관리자에게 권한을 넘긴 뒤 권한을 빼고 탈퇴해 주세요");
        String c = confirm == null ? "" : confirm.strip();
        if (!CONFIRM_TEXT.equals(c) && !CONFIRM_TEXT_ANY.equalsIgnoreCase(c)) // 한글을 치기 어려운 화면 언어도 있어 DELETE 도 받는다
            throw ApiException.invalid("확인을 위해 '" + CONFIRM_TEXT + "'라고 적어 주세요");
        if (needsPassword(uid) && (password == null || password.isEmpty() || !encoder.matches(password, u.getPasswordHash())))
            throw ApiException.forbidden("비밀번호가 맞지 않아요");

        List<String> files = privateFiles(uid);

        // 1) 개인 기록 지우기
        Object[] id = {uid};
        jdbc.update("delete from collection_recipes where collection_id in (select id from recipe_collections where user_id = ?)", id);
        for (String t : List.of("social_accounts", "device_tokens", "notifications", "pantry_entries", "shopping_items", "meal_entries",
                "saved_recipes", "recipe_collections", "recipe_notes", "ai_usage", "inventory_items", "tasting_notes", "ferment_batches",
                "lesson_progress", "short_likes", "brew_recipe_likes", "answer_helpful", "cook_likes", "puzzle_plays", "play_results"))
            jdbc.update("delete from " + t + " where user_id = ?", id);
        List<Long> followed = jdbc.queryForList("select creator_id from follows where follower_id = ?", Long.class, uid);
        jdbc.update("delete from follows where follower_id = ?", id);
        for (Long creator : followed) // FollowService 와 같은 규칙: 팔로워 수 = 실제 팔로우 수
            jdbc.update("update creator_profiles set followers = (select count(*) from follows where creator_id = ?) where user_id = ?", creator, creator);
        jdbc.update("delete from cook_logs where user_id = ? and public_review = false", id);
        jdbc.update("delete from recipe_texts where recipe_id in (select id from recipes where creator_id = ? and status = 'PRIVATE')", id);
        jdbc.update("delete from recipes where creator_id = ? and status = 'PRIVATE'", id);

        // 2) 남겨야 하는 기록에서 개인정보만 비우기
        jdbc.update("update tester_applications set ship_name = null, ship_phone = null, ship_address = null where user_id = ?", id);
        jdbc.update("update subscriptions set will_renew = false, billing_key = null, customer_key = null where user_id = ?", id);
        jdbc.update("update creator_profiles set handle = ?, bio = null, payout_bank = null, payout_account_masked = null where user_id = ?",
                "withdrawn-" + uid, uid);

        // 3) 사용자 줄: id · 가입일 · 탈퇴일만 남긴다
        u.setEmail("deleted-" + uid + "@deleted.invalid");
        u.setPasswordHash(encoder.encode(UUID.randomUUID().toString())); // 아무도 모르는 값(bcrypt 는 72바이트까지)
        u.setDisplayName(DELETED_NAME);
        u.setBirthDate(null);
        u.setAdultVerified(false);
        u.setAvoidIngredients(new ArrayList<>());
        u.setPantry(new ArrayList<>());
        u.setRoleList(List.of());
        u.setSuspended(true);
        u.setDeletedAt(Instant.now());
        users.save(u);

        revoked.add(uid);
        if (TransactionSynchronizationManager.isSynchronizationActive())
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { removeFiles(files); }
            });
        else removeFiles(files);
        log.info("account deleted: user {}", uid);
    }

    private List<String> privateFiles(long uid) {
        String in = String.join(",", PRIVATE_FILES.stream().map(p -> "'" + p + "'").toList());
        List<String> ids = new ArrayList<>(jdbc.queryForList("select id from stored_files where owner_id = ? and purpose in (" + in + ")", String.class, uid));
        // 비공개 요리 기록의 사진 · 영상(공개 후기 것은 남는다)
        ids.addAll(jdbc.queryForList("select photo_file_id from cook_logs where user_id = ? and public_review = false and photo_file_id is not null", String.class, uid));
        ids.addAll(jdbc.queryForList("select video_file_id from cook_logs where user_id = ? and public_review = false and video_file_id is not null", String.class, uid));
        return ids;
    }

    /** 파일은 기록을 다 지운 뒤에 지운다(실패해도 탈퇴는 끝난 것 — 남은 파일은 주인이 없어 누구에게도 다시 열리지 않는다) */
    private void removeFiles(List<String> ids) {
        for (String fid : ids) {
            try { storage.delete(fid); }
            catch (RuntimeException e) { log.warn("account deletion: file {} not removed: {}", fid, e.toString()); }
        }
    }
}
