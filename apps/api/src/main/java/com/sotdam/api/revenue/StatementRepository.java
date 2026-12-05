package com.sotdam.api.revenue;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StatementRepository extends JpaRepository<Statement, Long> {
    List<Statement> findByPayeeIdOrderByYmDesc(Long payeeId);
    List<Statement> findByYmOrderByPayableDesc(String ym);
    List<Statement> findAllByOrderByYmDescPayableDesc();
    Optional<Statement> findByPayeeIdAndYm(Long payeeId, String ym);
    List<Statement> findByYmAndStatus(String ym, String status);
    long countByStatus(String status);
}
