package com.sotdam.api.common;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** JSON 텍스트 컬럼용 정적 매퍼(엔티티 컨버터에서 사용). */
public final class Json {
    public static final JsonMapper MAPPER = JsonMapper.builder().findAndAddModules().build();

    private Json() {}

    public static String write(Object o) { return MAPPER.writeValueAsString(o); }
    public static <T> T read(String s, Class<T> type) { return MAPPER.readValue(s, type); }
    public static <T> T read(String s, TypeReference<T> type) { return MAPPER.readValue(s, type); }
}
