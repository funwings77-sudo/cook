package com.sotdam.api.worldmap;

import com.sotdam.api.recipe.RecipeDtos;
import com.sotdam.api.recipe.RecipeService.PageResult;
import org.springframework.web.bind.annotation.*;

/** 세계 레시피 지도(로그인 없이 · 읽기만) */
@RestController
@RequestMapping("/api/v1/world-map")
public class WorldMapController {
    private final WorldMapService service;
    public WorldMapController(WorldMapService service) { this.service = service; }

    @GetMapping
    public WorldMapService.World world(@RequestParam(required = false) String type, @RequestParam(required = false) String q,
                                       @RequestParam(defaultValue = "false") boolean old, @RequestParam(defaultValue = "false") boolean photo) {
        return service.world(WorldMapService.filter(type, q, old, photo));
    }

    @GetMapping("/{code}")
    public WorldMapService.Country country(@PathVariable String code, @RequestParam(required = false) String type, @RequestParam(required = false) String q,
                                           @RequestParam(defaultValue = "false") boolean old, @RequestParam(defaultValue = "false") boolean photo) {
        return service.country(code, WorldMapService.filter(type, q, old, photo));
    }

    @GetMapping("/{code}/recipes")
    public PageResult<RecipeDtos.RecipeCard> recipes(@PathVariable String code, @RequestParam(required = false) String region, @RequestParam(required = false) String type,
                                                     @RequestParam(required = false) String q, @RequestParam(defaultValue = "false") boolean old,
                                                     @RequestParam(defaultValue = "false") boolean photo, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return service.recipes(code, region, WorldMapService.filter(type, q, old, photo), page, size);
    }
}
