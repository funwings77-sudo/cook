package com.sotdam.api.recipe;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface RecipeRepository extends JpaRepository<Recipe, Long>, JpaSpecificationExecutor<Recipe> {
    Optional<Recipe> findBySlug(String slug);
    List<Recipe> findByCreatorIdOrderByUpdatedAtDesc(Long creatorId);
    List<Recipe> findByStatusOrderByUpdatedAtAsc(String status);
    long countByStatus(String status);
    long countByCreatorIdAndStatus(Long creatorId, String status);
    List<Recipe> findByStatus(String status);
    /** 본문이 한국어인 레시피만(번역하지 않은 원문 레시피 제외) — 재료 사전으로 맞추는 기능과 전체를 메모리에 올리는 곳에서 쓴다 */
    List<Recipe> findByStatusAndTextLanguageIsNull(String status);
    List<Recipe> findByTextLanguageIsNull();

    /** 단계에 반복 영상(loopVideoUrl)이 있는 공개 레시피 id — 숏폼 후보 */
    @org.springframework.data.jpa.repository.Query(value = "select id from recipes where status = 'PUBLISHED' and steps_json like '%\"loopVideoUrl\":\"%'", nativeQuery = true)
    List<Long> findPublishedIdsWithLoopVideo();
}
