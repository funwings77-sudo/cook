package com.sotdam.api.play;

import com.sotdam.api.common.Json;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;

/** 출시 문제 30개(play/daily-pot.json)를 넣는다. 이미 있는 문제는 건드리지 않는다(콘솔에서 고치거나 숨긴 것을 지킨다) */
@Component
@Order(80)
public class PuzzleSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(PuzzleSeeder.class);
    static final String LAUNCH = "출시 목록 30";
    private final PuzzleRepos.Puzzles puzzles;

    public PuzzleSeeder(PuzzleRepos.Puzzles puzzles) { this.puzzles = puzzles; }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws Exception {
        int n = 0;
        for (JsonNode x : Json.MAPPER.readTree(new ClassPathResource("play/daily-pot.json").getContentAsString(StandardCharsets.UTF_8))) {
            String code = x.get("code").asText();
            if (puzzles.findByCode(code).isPresent()) continue;
            Puzzle z = new Puzzle();
            z.setCode(code); z.setAnswer(x.get("answer").asText()); z.setCountry(x.get("country").asText());
            z.setClues(list(x.get("clues"))); z.setOptions(list(x.get("options"))); z.setStory(x.get("story").asText());
            z.setDifficulty(x.get("difficulty").asInt()); z.setRecipeRef(x.get("recipeRef").asText());
            z.setStatus("APPROVED"); z.setReviewer(LAUNCH); z.setReviewedAt(Instant.now());
            PuzzleAdmin.check(z);
            puzzles.save(z);
            n++;
        }
        if (n > 0) log.info("오늘의 한 솥: 문제 {}개 넣음", n);
    }

    private static List<String> list(JsonNode a) { List<String> o = new ArrayList<>(); a.forEach(v -> o.add(v.asText())); return o; }
}
