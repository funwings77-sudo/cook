package com.sotdam.api.common;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.core.type.TypeReference;

public final class JsonConverters {
    private JsonConverters() {}

    @Converter
    public static class StringList implements AttributeConverter<List<String>, String> {
        public String convertToDatabaseColumn(List<String> v) { return Json.write(v == null ? List.of() : v); }
        public List<String> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? new ArrayList<>() : Json.read(s, new TypeReference<List<String>>() {});
        }
    }

    @Converter
    public static class StringMap implements AttributeConverter<Map<String, String>, String> {
        public String convertToDatabaseColumn(Map<String, String> v) { return v == null ? null : Json.write(v); }
        public Map<String, String> convertToEntityAttribute(String s) {
            return s == null || s.isBlank() ? null : Json.read(s, new TypeReference<LinkedHashMap<String, String>>() {});
        }
    }
}
