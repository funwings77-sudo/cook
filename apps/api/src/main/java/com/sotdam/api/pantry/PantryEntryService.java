package com.sotdam.api.pantry;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.discovery.IngredientService;
import com.sotdam.api.pantry.PantryDtos.PantryEntry;
import com.sotdam.api.pantry.PantryDtos.PantryRecognize;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 두는 곳·양·기한까지 담은 내 냉장고(/me/pantry/entries).
 * 기존 이름 목록(users.pantry, /me/pantry·장보기·바코드가 바꿈)이 '무엇이 있는지'의 기준이라,
 * 읽을 때마다 이름 목록과 맞춘다: 목록에 있는 이름은 저장된 자세한 정보를 붙이고, 처음 보는 이름은 재료 사전으로 두는 곳을 추정한다.
 */
@Service
public class PantryEntryService {
    public static final int MAX = 100;

    private final PantryEntryEntity.Repo repo;
    private final UserRepository users;
    private final PantryRecognizer recognizer;

    public PantryEntryService(PantryEntryEntity.Repo repo, UserRepository users, PantryRecognizer recognizer) {
        this.repo = repo;
        this.users = users;
        this.recognizer = recognizer;
    }

    static String key(String name) { return IngredientService.norm(name); }

    @Transactional(readOnly = true)
    public List<PantryEntry> entries(long uid) {
        User u = users.findById(uid).orElseThrow(ApiException::unauthorized);
        return reconcile(u.getPantry(), repo.findByUserIdOrderBySortOrderAscIdAsc(uid));
    }

    List<PantryEntry> reconcile(List<String> names, List<PantryEntryEntity> stored) {
        Map<String, PantryEntryEntity> byKey = new HashMap<>();
        for (PantryEntryEntity e : stored) byKey.putIfAbsent(key(e.getName()), e);
        List<PantryEntry> out = new ArrayList<>();
        for (String n : names == null ? List.<String>of() : names) {
            PantryEntryEntity e = byKey.get(key(n));
            if (e != null) {
                out.add(new PantryEntry(n, e.getSlug(), e.getZone(), e.getQty(), e.getUnit(), e.getBestBefore() == null ? null : e.getBestBefore().toString()));
            } else {
                PantryRecognize r = recognizer.recognize(n);
                out.add(new PantryEntry(n, r.confidence() >= 0.6 ? r.slug() : null, r.zone(), null, null, null));
            }
        }
        return out;
    }

    @Transactional
    public List<PantryEntry> save(long uid, List<PantryEntry> items) {
        User u = users.findById(uid).orElseThrow(ApiException::unauthorized);
        List<PantryEntry> in = items == null ? List.of() : items;
        if (in.size() > MAX) throw ApiException.invalid("냉장고에는 재료를 " + MAX + "개까지 담을 수 있어요");
        List<PantryEntry> clean = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (PantryEntry e : in) {
            if (e == null || e.name() == null || e.name().isBlank()) continue;
            String name = e.name().trim();
            if (name.length() > 80) throw ApiException.invalid("재료 이름은 80자까지예요");
            if (!seen.add(key(name))) continue;
            clean.add(validate(name, e));
        }
        repo.deleteByUser(uid);
        repo.flush();
        int order = 0;
        for (PantryEntry e : clean) {
            PantryEntryEntity x = new PantryEntryEntity();
            x.setUserId(uid); x.setName(e.name()); x.setSlug(e.slug()); x.setZone(e.zone()); x.setQty(e.qty()); x.setUnit(e.unit());
            x.setBestBefore(e.bestBefore() == null ? null : LocalDate.parse(e.bestBefore()));
            x.setSortOrder(order++); x.setUpdatedAt(Instant.now());
            repo.save(x);
        }
        u.setPantry(clean.stream().map(PantryEntry::name).toList());
        return clean;
    }

    /** 이름 목록(/me/pantry PUT)이 바뀌면 자세한 정보 중 빠진 이름을 지운다(새 이름은 읽을 때 추정) */
    @Transactional
    public void syncNames(long uid, List<String> names) {
        Set<String> keep = new HashSet<>();
        for (String n : names) keep.add(key(n));
        for (PantryEntryEntity e : repo.findByUserIdOrderBySortOrderAscIdAsc(uid)) if (!keep.contains(key(e.getName()))) repo.delete(e);
    }

    private PantryEntry validate(String name, PantryEntry e) {
        String zone = e.zone();
        String slug = e.slug() == null || e.slug().isBlank() ? null : e.slug().trim();
        if (zone == null || zone.isBlank() || slug == null) {
            PantryRecognize r = recognizer.recognize(name);
            if (zone == null || zone.isBlank()) zone = r.zone();
            if (slug == null && r.confidence() >= 0.6) slug = r.slug();
        }
        zone = zone.trim().toUpperCase(Locale.ROOT);
        if (!PantryDtos.ZONES.contains(zone)) throw ApiException.invalid("두는 곳은 FRIDGE·FREEZER·ROOM·SEASONING 중 하나예요");
        if (slug != null && slug.length() > 80) slug = null;
        Double qty = e.qty();
        String unit = e.unit() == null || e.unit().isBlank() ? null : e.unit().trim();
        if (qty != null && (qty <= 0 || qty > 1_000_000 || qty.isNaN())) throw ApiException.invalid("양은 0보다 커야 해요");
        if (unit != null && !PantryDtos.UNITS.contains(unit)) throw ApiException.invalid("알 수 없는 단위예요: " + unit);
        if (qty == null) unit = null;
        String bb = e.bestBefore() == null || e.bestBefore().isBlank() ? null : e.bestBefore().trim();
        if (bb != null) {
            try { bb = LocalDate.parse(bb).toString(); } catch (DateTimeParseException ex) { throw ApiException.invalid("기한은 YYYY-MM-DD로 적어 주세요"); }
        }
        return new PantryEntry(name, slug, zone, qty, unit, bb);
    }
}
