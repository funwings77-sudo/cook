package com.sotdam.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sotdam.api.publicdata.RegionGuess;
import org.junit.jupiter.api.Test;

/** 공개 레시피 지역 붙이기: 이름에 지역이 분명할 때만, 애매하면 붙이지 않는다 */
class RegionGuessTest {
    @Test
    void 이름에_지역이_분명하면_붙인다() {
        assertThat(RegionGuess.guess("KR", "담양식떡갈비&야채쌈")).isEqualTo("전라도");
        assertThat(RegionGuess.guess("KR", "제주도 빙떡, 귤간장소스")).isEqualTo("제주도");
        assertThat(RegionGuess.guess("KR", "맑은부대찌개")).isEqualTo("경기도");
        assertThat(RegionGuess.guess("KR", "닭갈비볶음면")).isEqualTo("강원도");
        assertThat(RegionGuess.guess("IT", "카르보나라")).isEqualTo("라치오");
        assertThat(RegionGuess.guess("ES", "발렌시아 파에야(스페인식 닭고기 토끼고기 쌀요리)")).isEqualTo("발렌시아");
        assertThat(RegionGuess.guess("CN", "마파두부(매콤한 두부 돼지고기 볶음)")).isEqualTo("쓰촨");
    }

    @Test
    void 애매하거나_모르면_붙이지_않는다() {
        assertThat(RegionGuess.guess("KR", "대구탕")).isNull(); // 대구는 생선이기도 하다
        assertThat(RegionGuess.guess("KR", "김치볶음밥")).isNull();
        assertThat(RegionGuess.guess("IT", "아로마 허브 파스타")).isNull(); // '로마'로 잘못 붙지 않게
        assertThat(RegionGuess.guess("ZZ", "제주 흑돼지")).isNull();
        assertThat(RegionGuess.guess(null, "닭갈비")).isNull();
    }
}
