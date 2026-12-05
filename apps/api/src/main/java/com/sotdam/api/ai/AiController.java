package com.sotdam.api.ai;

import com.sotdam.api.security.CurrentUser;
import java.util.List;
import org.springframework.web.bind.annotation.*;

/** /ai/* — 키가 없으면 규칙 엔진(engine: RULES). 하루·한 달 한도는 AiUsageService */
@RestController
@RequestMapping("/api/v1/ai")
public class AiController {
    private final AiService ai;

    public AiController(AiService ai) { this.ai = ai; }

    @GetMapping("/usage")
    public AiService.Usage usage() { return ai.usage(CurrentUser.id()); }

    public record PantryBody(List<String> ingredients, Integer maxMinutes, Integer servings, List<String> diets) {}

    @PostMapping("/pantry-recipe")
    public AiService.PantryResult pantryRecipe(@RequestBody(required = false) PantryBody b) {
        PantryBody x = b == null ? new PantryBody(null, null, null, null) : b;
        return ai.pantryRecipe(CurrentUser.id(), x.ingredients(), x.maxMinutes(), x.servings(), x.diets());
    }

    public record FermentBody(Long batchId, String symptom, String photoUploadId) {}

    @PostMapping("/ferment-help")
    public AiService.FermentResult fermentHelp(@RequestBody FermentBody b) {
        return ai.fermentHelp(CurrentUser.id(), b.batchId(), b.symptom(), b.photoUploadId());
    }

    public record SubstituteBody(Long recipeId, String ingredient) {}

    @PostMapping("/substitute")
    public AiService.SubstituteResult substitute(@RequestBody SubstituteBody b) {
        return ai.substitute(CurrentUser.id(), b.recipeId(), b.ingredient());
    }
}
