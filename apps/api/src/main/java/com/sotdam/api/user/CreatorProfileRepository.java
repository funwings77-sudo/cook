package com.sotdam.api.user;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CreatorProfileRepository extends JpaRepository<CreatorProfile, Long> {
    Optional<CreatorProfile> findByHandle(String handle);
    List<CreatorProfile> findByDataLicenseOptInTrue();
}
