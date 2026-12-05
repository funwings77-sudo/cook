package com.sotdam.api.partner;

import com.sotdam.api.discovery.DiscoveryDtos.AnalyzeRequest;
import com.sotdam.api.discovery.DiscoveryDtos.IngredientInfo;
import com.sotdam.api.discovery.DiscoveryDtos.NutritionAnalysis;
import com.sotdam.api.discovery.IngredientService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.web.bind.annotation.*;

/**
 * 데이터 API 재료·영양(FREE·PRO 모두). 재료 사전(B1 IngredientService)에 그대로 맡기고, 키 확인·계량·출처 헤더는 PartnerApiKeyFilter가 한다.
 * 영양값은 USDA FDC(CC0)·식약처 기준 근사값이며 응답의 source를 함께 표시해야 한다.
 */
@RestController
@RequestMapping("/partner/v1")
public class PartnerIngredientController {
    private final IngredientService ingredients;

    public PartnerIngredientController(IngredientService ingredients) { this.ingredients = ingredients; }

    @GetMapping("/ingredients")
    public List<IngredientInfo> search(HttpServletRequest req, @RequestParam(required = false) String q, @RequestParam(defaultValue = "20") int size) {
        PartnerRecipeController.metered(req);
        return ingredients.search(q, Math.max(1, Math.min(size, 50)));
    }

    @GetMapping("/ingredients/{slug}")
    public IngredientInfo get(HttpServletRequest req, @PathVariable String slug) {
        PartnerRecipeController.metered(req);
        return ingredients.get(slug);
    }

    @PostMapping("/nutrition/analyze")
    public NutritionAnalysis analyze(HttpServletRequest req, @RequestBody AnalyzeRequest b) {
        PartnerRecipeController.metered(req);
        if (b != null && b.lines() != null && b.lines().size() > 100) throw com.sotdam.api.common.ApiException.invalid("재료는 100줄까지 분석해요");
        return ingredients.analyze(b == null || b.lines() == null ? List.of() : b.lines(), b == null ? null : b.servings());
    }
}
