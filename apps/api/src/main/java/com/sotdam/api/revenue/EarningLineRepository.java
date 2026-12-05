package com.sotdam.api.revenue;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EarningLineRepository extends JpaRepository<EarningLine, Long> {
    List<EarningLine> findByPayeeIdAndYm(Long payeeId, String ym);
    List<EarningLine> findByYm(String ym);
    @Query("select distinct e.payeeId from EarningLine e where e.ym = :ym")
    List<Long> payeesIn(String ym);
    List<EarningLine> findByRef(String ref);
    boolean existsByYmAndStream(String ym, String stream);
}
