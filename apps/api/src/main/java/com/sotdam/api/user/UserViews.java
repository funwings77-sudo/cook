package com.sotdam.api.user;

import com.sotdam.api.billing.EntitlementService;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class UserViews {
    public record UserView(long id, String email, String displayName, List<String> roles, boolean adultVerified, String plan,
                           List<String> avoidIngredients, String unit, String createdAt, Boolean suspended) {}

    private final EntitlementService entitlements;

    public UserViews(EntitlementService entitlements) { this.entitlements = entitlements; }

    public UserView of(User u) {
        return new UserView(u.getId(), u.getEmail(), u.getDisplayName(), u.roleList(), u.isAdultVerified(), entitlements.planOf(u.getId()),
                u.getAvoidIngredients(), u.getUnit(), u.getCreatedAt().toString(), null);
    }

    public UserView admin(User u) {
        return new UserView(u.getId(), u.getEmail(), u.getDisplayName(), u.roleList(), u.isAdultVerified(), entitlements.planOf(u.getId()),
                u.getAvoidIngredients(), u.getUnit(), u.getCreatedAt().toString(), u.isSuspended());
    }
}
