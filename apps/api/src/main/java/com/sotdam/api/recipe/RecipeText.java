package com.sotdam.api.recipe;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * 레시피의 다른 언어 글(레시피 화면·요리 모드 두 언어 보기·읽어 주기·목록 제목).
 * AI 가 그때그때 만든 글은 한국어 본문 해시(contentHash)가 같을 때만, 미리 번역해 둔 공개 레시피 글은
 * 원문 해시(sourceHash = 레시피의 sourceHash)가 같을 때만 다시 쓴다.
 */
@Entity
@Table(name = "recipe_texts")
@Getter
@Setter
public class RecipeText {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private long recipeId;
    private String lang;
    private String contentHash;
    private String bodyJson;
    private Instant createdAt = Instant.now();
    /** 미리 번역한 글이면 번역한 원문의 해시(공개 레시피 파일 hash), AI 가 그때 만든 글이면 null */
    private String sourceHash;
    /** 번역 제목(목록 카드용) */
    private String title;

    public interface Repo extends JpaRepository<RecipeText, Long> {
        Optional<RecipeText> findByRecipeIdAndLang(long recipeId, String lang);

        /** [recipeId, title] — 목록 제목 */
        @Query("select t.recipeId, t.title from RecipeText t where t.lang = :lang and t.title is not null and t.sourceHash is not null")
        List<Object[]> titles(@Param("lang") String lang);

        /** [id, recipeId, sourceHash] — 미리 번역 넣기에서 이미 있는 것 비교 */
        @Query("select t.id, t.recipeId, t.sourceHash from RecipeText t where t.lang = :lang")
        List<Object[]> hashes(@Param("lang") String lang);
    }
}
