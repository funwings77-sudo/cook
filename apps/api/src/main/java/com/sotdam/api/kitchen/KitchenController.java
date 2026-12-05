package com.sotdam.api.kitchen;

import com.sotdam.api.billing.EntitlementService;
import com.sotdam.api.common.ApiException;
import com.sotdam.api.recipe.Recipe;
import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeRepository;
import com.sotdam.api.security.CurrentUser;
import com.sotdam.api.user.User;
import com.sotdam.api.user.UserRepository;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** 장보기 · 레시피 박스 · 레시피 메모 (/me/shopping, /me/collections, /me/notes) */
@RestController
@RequestMapping("/api/v1/me")
public class KitchenController {
    private final ShoppingService shopping;
    private final Collections.Boxes boxes;
    private final Collections.Entries entries;
    private final Collections.Notes notes;
    private final RecipeRepository recipes;
    private final RecipeFacts facts;
    private final UserRepository users;
    private final EntitlementService entitlements;

    public KitchenController(ShoppingService shopping, Collections.Boxes boxes, Collections.Entries entries, Collections.Notes notes,
                             RecipeRepository recipes, RecipeFacts facts, UserRepository users, EntitlementService entitlements) {
        this.shopping = shopping;
        this.boxes = boxes;
        this.entries = entries;
        this.notes = notes;
        this.recipes = recipes;
        this.facts = facts;
        this.users = users;
        this.entitlements = entitlements;
    }

    // ───────── 장보기 ─────────
    @GetMapping("/shopping")
    public ShoppingService.ListView shopping() { return shopping.view(CurrentUser.id()); }

    public record AddItem(String name, String amount) {}

    @PostMapping("/shopping/items")
    public ShoppingService.ListView addItem(@RequestBody AddItem b) { return shopping.add(CurrentUser.id(), b.name(), b.amount()); }

    public record FromRecipe(Long recipeId, Integer servings, Boolean skipPantry) {}

    @PostMapping("/shopping/from-recipe")
    public ShoppingService.ListView fromRecipe(@RequestBody FromRecipe b) {
        if (b.recipeId() == null) throw ApiException.invalid("recipeId가 필요해요");
        return shopping.fromRecipe(CurrentUser.id(), b.recipeId(), b.servings(), Boolean.TRUE.equals(b.skipPantry()));
    }

    public record UpdateItem(Boolean checked, String name, String amount) {}

    @PatchMapping("/shopping/items/{id}")
    public ShoppingService.ListView updateItem(@PathVariable long id, @RequestBody UpdateItem b) {
        return shopping.update(CurrentUser.id(), id, b.checked(), b.name(), b.amount());
    }

    @DeleteMapping("/shopping/items/{id}")
    public ShoppingService.ListView removeItem(@PathVariable long id) { return shopping.remove(CurrentUser.id(), id); }

    @PostMapping("/shopping/clear-checked")
    public ShoppingService.ListView clearChecked() { return shopping.clearChecked(CurrentUser.id()); }

    @PostMapping("/shopping/checked-to-pantry")
    public ShoppingService.ListView checkedToPantry() { return shopping.checkedToPantry(CurrentUser.id()); }

    @GetMapping("/shopping/cart-items")
    public List<ShoppingService.CartItem> cartItems() { return shopping.cartItems(CurrentUser.id()); }

    // ───────── 레시피 박스 ─────────
    public record CollectionView(long id, String name, String emoji, long count, List<String> coverUrls, String updatedAt) {}

    private CollectionView view(Collections.Box b) {
        List<String> covers = entries.findByCollectionIdOrderByCreatedAtDesc(b.getId()).stream()
                .map(e -> recipes.findById(e.getRecipeId()).map(Recipe::getCoverUrl).orElse(null))
                .filter(Objects::nonNull).limit(4).toList();
        return new CollectionView(b.getId(), b.getName(), b.getEmoji(), entries.countByCollectionId(b.getId()), covers, b.getUpdatedAt().toString());
    }

    private Collections.Box box(long id) {
        long uid = CurrentUser.id();
        return boxes.findById(id).filter(b -> b.getUserId() == uid).orElseThrow(() -> ApiException.notFound("레시피 박스"));
    }

    private static void validate(String name, String emoji) {
        if (name != null && (name.isBlank() || name.length() > 40)) throw ApiException.invalid("박스 이름은 1~40자예요");
        if (emoji != null && emoji.length() > 8) throw ApiException.invalid("이모지는 하나만 골라 주세요");
    }

    @GetMapping("/collections")
    @Transactional(readOnly = true)
    public List<CollectionView> collections() { return boxes.findByUserIdOrderByUpdatedAtDesc(CurrentUser.id()).stream().map(this::view).toList(); }

    public record BoxBody(String name, String emoji) {}

    @PostMapping("/collections")
    @Transactional
    public CollectionView create(@RequestBody BoxBody b) {
        long uid = CurrentUser.id();
        if (b.name() == null) throw ApiException.invalid("박스 이름을 적어 주세요");
        validate(b.name(), b.emoji());
        int limit = PersonalLimits.collections(entitlements.planOf(uid));
        if (boxes.countByUserId(uid) >= limit)
            throw PersonalLimits.planRequired("무료 회원은 레시피 박스를 " + limit + "개까지 만들 수 있어요. 구독하면 무제한이에요");
        Collections.Box x = new Collections.Box();
        x.setUserId(uid); x.setName(b.name().trim()); x.setEmoji(b.emoji());
        return view(boxes.save(x));
    }

    @PutMapping("/collections/{id}")
    @Transactional
    public CollectionView update(@PathVariable long id, @RequestBody BoxBody b) {
        Collections.Box x = box(id);
        validate(b.name(), b.emoji());
        if (b.name() != null) x.setName(b.name().trim());
        if (b.emoji() != null) x.setEmoji(b.emoji().isBlank() ? null : b.emoji());
        x.setUpdatedAt(Instant.now());
        return view(x);
    }

    @DeleteMapping("/collections/{id}")
    @Transactional
    public ResponseEntity<Void> delete(@PathVariable long id) {
        Collections.Box x = box(id);
        entries.deleteByCollectionId(x.getId());
        boxes.delete(x);
        return ResponseEntity.noContent().build();
    }

    public record CollectionDetail(CollectionView collection, List<RecipeDtos.RecipeCard> recipes) {}

    @GetMapping("/collections/{id}")
    @Transactional(readOnly = true)
    public CollectionDetail get(@PathVariable long id) {
        Collections.Box x = box(id);
        User u = users.findById(x.getUserId()).orElseThrow(ApiException::unauthorized);
        List<RecipeDtos.RecipeCard> cards = entries.findByCollectionIdOrderByCreatedAtDesc(x.getId()).stream()
                .map(e -> recipes.findById(e.getRecipeId()).orElse(null))
                .filter(r -> RecipeFacts.visibleTo(r, u)).map(r -> facts.card(r, u.getPantry())).toList();
        return new CollectionDetail(view(x), cards);
    }

    public record AddRecipe(Long recipeId) {}

    @PostMapping("/collections/{id}/recipes")
    @Transactional
    public CollectionView addRecipe(@PathVariable long id, @RequestBody AddRecipe b) {
        Collections.Box x = box(id);
        if (b.recipeId() == null) throw ApiException.invalid("recipeId가 필요해요");
        facts.usable(b.recipeId(), x.getUserId());
        if (entries.findByCollectionIdAndRecipeId(x.getId(), b.recipeId()).isEmpty()) {
            if (entries.countByCollectionId(x.getId()) >= 1000) throw ApiException.invalid("박스 하나에 1,000개까지 담을 수 있어요");
            Collections.Entry e = new Collections.Entry();
            e.setCollectionId(x.getId()); e.setRecipeId(b.recipeId());
            entries.save(e);
            x.setUpdatedAt(Instant.now());
        }
        return view(x);
    }

    @DeleteMapping("/collections/{id}/recipes/{recipeId}")
    @Transactional
    public CollectionView removeRecipe(@PathVariable long id, @PathVariable long recipeId) {
        Collections.Box x = box(id);
        entries.findByCollectionIdAndRecipeId(x.getId(), recipeId).ifPresent(e -> { entries.delete(e); x.setUpdatedAt(Instant.now()); });
        return view(x);
    }

    @GetMapping("/collections/containing/{recipeId}")
    @Transactional(readOnly = true)
    public List<Long> containing(@PathVariable long recipeId) { return entries.containing(CurrentUser.id(), recipeId); }

    // ───────── 레시피 메모 ─────────
    public record NoteView(long recipeId, String text, String updatedAt) {}

    @GetMapping("/notes/{recipeId}")
    @Transactional(readOnly = true)
    public NoteView note(@PathVariable long recipeId) {
        return notes.findByUserIdAndRecipeId(CurrentUser.id(), recipeId)
                .map(n -> new NoteView(recipeId, n.getNoteText(), n.getUpdatedAt().toString()))
                .orElse(new NoteView(recipeId, "", null));
    }

    public record NoteBody(String text) {}

    @PutMapping("/notes/{recipeId}")
    @Transactional
    public NoteView saveNote(@PathVariable long recipeId, @RequestBody NoteBody b) {
        long uid = CurrentUser.id();
        String text = b.text() == null ? "" : b.text().strip();
        if (text.length() > 5000) throw ApiException.invalid("메모는 5,000자까지예요");
        var existing = notes.findByUserIdAndRecipeId(uid, recipeId);
        if (text.isEmpty()) {
            existing.ifPresent(notes::delete);
            return new NoteView(recipeId, "", null);
        }
        facts.usable(recipeId, uid);
        Collections.Note n = existing.orElseGet(Collections.Note::new);
        n.setUserId(uid); n.setRecipeId(recipeId); n.setNoteText(text); n.setUpdatedAt(Instant.now());
        notes.save(n);
        return new NoteView(recipeId, text, n.getUpdatedAt().toString());
    }
}
