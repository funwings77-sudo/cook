package com.sotdam.api.revenue;

import com.sotdam.api.common.Json;
import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PolicyService {
    public interface Repo extends JpaRepository<PolicyEntity, Integer> {}

    private final Repo repo;

    public PolicyService(Repo repo) { this.repo = repo; }

    @Transactional(readOnly = true)
    public RevenuePolicy current() {
        return repo.findById(1).map(p -> Json.read(p.getPolicyJson(), RevenuePolicy.class)).orElseGet(RevenuePolicy::defaults);
    }

    @Transactional
    public RevenuePolicy save(RevenuePolicy p, Long by) {
        p.validate();
        PolicyEntity e = repo.findById(1).orElseGet(() -> { PolicyEntity n = new PolicyEntity(); n.setId(1); return n; });
        e.setPolicyJson(Json.write(p));
        e.setUpdatedAt(Instant.now());
        e.setUpdatedBy(by);
        repo.save(e);
        return p;
    }
}
