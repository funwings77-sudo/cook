package com.sotdam.api.recipe;

import com.sotdam.api.common.Json;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.ArrayList;
import java.util.List;
import tools.jackson.core.type.TypeReference;

final class RecipeJson {
    private RecipeJson() {}

    @Converter
    static class Ingredients implements AttributeConverter<List<RecipeDtos.Ingredient>, String> {
        public String convertToDatabaseColumn(List<RecipeDtos.Ingredient> v) { return Json.write(v == null ? List.of() : v); }
        public List<RecipeDtos.Ingredient> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? new ArrayList<>() : Json.read(s, new TypeReference<List<RecipeDtos.Ingredient>>() {});
        }
    }

    @Converter
    static class Steps implements AttributeConverter<List<RecipeDtos.Step>, String> {
        public String convertToDatabaseColumn(List<RecipeDtos.Step> v) { return Json.write(v == null ? List.of() : v); }
        public List<RecipeDtos.Step> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? new ArrayList<>() : Json.read(s, new TypeReference<List<RecipeDtos.Step>>() {});
        }
    }

    @Converter
    static class OriginalConv implements AttributeConverter<RecipeDtos.Original, String> {
        public String convertToDatabaseColumn(RecipeDtos.Original v) { return v == null ? null : Json.write(v); }
        public RecipeDtos.Original convertToEntityAttribute(String s) { return s == null || s.isBlank() ? null : Json.read(s, RecipeDtos.Original.class); }
    }

    @Converter
    static class CoverCreditConv implements AttributeConverter<RecipeDtos.CoverCredit, String> {
        public String convertToDatabaseColumn(RecipeDtos.CoverCredit v) { return v == null ? null : Json.write(v); }
        public RecipeDtos.CoverCredit convertToEntityAttribute(String s) { return s == null || s.isBlank() ? null : Json.read(s, RecipeDtos.CoverCredit.class); }
    }

    @Converter
    static class NutritionConv implements AttributeConverter<RecipeDtos.Nutrition, String> {
        public String convertToDatabaseColumn(RecipeDtos.Nutrition v) { return v == null ? null : Json.write(v); }
        public RecipeDtos.Nutrition convertToEntityAttribute(String s) { return s == null || s.isBlank() ? null : Json.read(s, RecipeDtos.Nutrition.class); }
    }
}
