package com.sotdam.api.search;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** 찾기 기록 한 줄(V17). 인기 검색어 · 많이 찾는 레시피를 셀 때만 쓴다 — 사람마다의 최근 검색어는 기기에 둔다. */
@Entity
@Table(name = "search_logs")
@Getter
@Setter
public class SearchLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String kind;
    private String lang = "ko";
    private String term;
    private String termKey;
    private Long recipeId;
    private String actor;
    private Instant createdAt = Instant.now();

    public interface Repo extends JpaRepository<SearchLog, Long> {
        /** [termKey, 보여 줄 글자, 사람 수] — 같은 사람이 여러 번 찾아도 한 번 */
        @Query("select l.termKey, max(l.term), count(distinct l.actor) from SearchLog l "
                + "where l.kind = 'QUERY' and l.lang = :lang and l.createdAt >= :from and l.createdAt < :to group by l.termKey order by count(distinct l.actor) desc, max(l.createdAt) desc")
        List<Object[]> topTerms(@Param("lang") String lang, @Param("from") Instant from, @Param("to") Instant to, org.springframework.data.domain.Pageable page);

        /** [recipeId, 사람 수] */
        @Query("select l.recipeId, count(distinct l.actor) from SearchLog l "
                + "where l.kind = 'PICK' and l.lang = :lang and l.recipeId is not null and l.createdAt >= :from group by l.recipeId order by count(distinct l.actor) desc")
        List<Object[]> topPicks(@Param("lang") String lang, @Param("from") Instant from, org.springframework.data.domain.Pageable page);

        @Modifying
        @Query("delete from SearchLog l where l.createdAt < :before")
        int deleteOlderThan(@Param("before") Instant before);
    }
}
