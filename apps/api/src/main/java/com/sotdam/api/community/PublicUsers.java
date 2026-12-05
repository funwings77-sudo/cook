package com.sotdam.api.community;

import com.sotdam.api.user.CreatorProfileRepository;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import org.springframework.stereotype.Component;

/**
 * 공개 프로필 한 줄(PublicUser)과 배지.
 *  STAFF = 운영자(ADMIN·SUPER_MASTER) · EXPERT = 그 게시판 분류에 검수(verified) 공개 레시피가 있는 크리에이터 · CREATOR = 크리에이터·사업자
 */
@Component
public class PublicUsers {
    public record PublicUser(long id, String displayName, String avatarUrl, String badge) {}

    private final UserRepository users;
    private final CreatorProfileRepository profiles;
    private final CommunityRepos.CommunityRecipes recipes;

    public PublicUsers(UserRepository users, CreatorProfileRepository profiles, CommunityRepos.CommunityRecipes recipes) {
        this.users = users;
        this.profiles = profiles;
        this.recipes = recipes;
    }

    /** 게시판 → 레시피 분류(GENERAL은 아무 분류나) */
    public static String categoryOf(String board) {
        return switch (board == null ? "GENERAL" : board) {
            case "COOKING" -> "COOKING";
            case "BAKING" -> "BAKING";
            case "FERMENT" -> "FERMENTATION";
            default -> null;
        };
    }

    public boolean isExpert(long userId, String category) {
        return category == null ? recipes.existsByCreatorIdAndStatusAndVerifiedTrue(userId, "PUBLISHED")
                : recipes.existsByCreatorIdAndStatusAndVerifiedTrueAndCategory(userId, "PUBLISHED", category);
    }

    /** category: 배지 판정 분류(레시피 분류 COOKING·BAKING·FERMENTATION, null이면 아무 분류) */
    public String badge(User u, String category) {
        if (u == null) return null;
        if (u.roleList().contains("ADMIN") || u.roleList().contains("SUPER_MASTER")) return "STAFF";
        boolean creator = u.roleList().contains("CREATOR") || u.roleList().contains("BUSINESS") || profiles.existsById(u.getId());
        if (!creator) return null;
        return isExpert(u.getId(), category) ? "EXPERT" : "CREATOR";
    }

    public PublicUser of(long userId, String category) {
        User u = users.findById(userId).orElse(null);
        if (u == null) return new PublicUser(userId, "알 수 없음", null, null);
        return new PublicUser(u.getId(), u.getDisplayName(), null, badge(u, category));
    }
}
