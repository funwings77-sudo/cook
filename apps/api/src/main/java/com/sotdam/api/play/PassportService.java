package com.sotdam.api.play;

import com.sotdam.api.upload.StorageService;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 세계 한 솥 여권: 요리를 끝내고 사진을 남긴 나라에만 도장이 찍힌다(레시피를 본 것만으로는 찍히지 않는다). 본인만 본다 */
@Service
public class PassportService {
    private final JdbcTemplate jdbc;
    private final StorageService storage;

    public PassportService(JdbcTemplate jdbc, StorageService storage) {
        this.jdbc = jdbc;
        this.storage = storage;
    }

    public record Stamp(String country, int dishes, String firstAt, String lastAt, long recipeId, String recipeTitle, String recipeSlug, String photoUrl) {}
    /** waiting = 만들었지만 사진이 없어 아직 도장이 없는 나라 · totalCountries = 공개 레시피가 있는 나라 수 */
    public record Passport(List<Stamp> stamps, List<String> waiting, int totalCountries) {}

    private record Row(String country, long recipeId, String title, String slug, String photo, Instant at) {}

    @Transactional(readOnly = true)
    public Passport of(long uid) {
        List<Row> rows = jdbc.query("select r.country, r.id, r.title, r.slug, c.photo_file_id, c.cooked_at from cook_logs c join recipes r on r.id = c.recipe_id "
                        + "where c.user_id = ? and r.status = 'PUBLISHED' and r.country is not null and r.country <> 'ZZ' order by c.cooked_at",
                (rs, i) -> { Timestamp t = rs.getTimestamp(6); return new Row(rs.getString(1), rs.getLong(2), rs.getString(3), rs.getString(4), rs.getString(5), t.toInstant()); }, uid);
        Map<String, List<Row>> by = new LinkedHashMap<>();
        for (Row r : rows) by.computeIfAbsent(r.country(), k -> new ArrayList<>()).add(r);
        List<Stamp> stamps = new ArrayList<>();
        List<String> waiting = new ArrayList<>();
        by.forEach((c, xs) -> {
            List<Row> shot = xs.stream().filter(x -> x.photo() != null).toList();
            if (shot.isEmpty()) { waiting.add(c); return; }
            Row last = shot.get(shot.size() - 1);
            stamps.add(new Stamp(c, (int) shot.stream().map(Row::recipeId).distinct().count(), shot.get(0).at().toString(), last.at().toString(),
                    last.recipeId(), last.title(), last.slug(), storage.urlForId(last.photo()).orElse(null)));
        });
        stamps.sort(Comparator.comparing(Stamp::lastAt).reversed());
        Integer total = jdbc.queryForObject("select count(distinct country) from recipes where status = 'PUBLISHED' and country is not null and country <> 'ZZ'", Integer.class);
        return new Passport(stamps, waiting, total == null ? 0 : total);
    }
}
