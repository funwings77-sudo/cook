package com.sotdam.api.extract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * ffmpeg 로 실제 영상(20초: 빨강 6초 → 초록 8초 → 시험 화면 6초 + 440Hz 소리)을 만들어 장면 · 소리 뽑기를 확인한다.
 * ffmpeg 가 없으면 건너뛴다(서버 · 개발 PC 에서는 돈다). 다른 곳의 ffmpeg 는 SOTDAM_TEST_FFMPEG_DIR 로.
 */
class MediaToolsTest {
    static Path dir;
    static Path video;
    static MediaTools tools;

    static String bin(String name) {
        String d = System.getenv("SOTDAM_TEST_FFMPEG_DIR");
        return d == null || d.isBlank() ? name : Path.of(d, name).toString();
    }

    @BeforeAll
    static void make() throws Exception {
        tools = new MediaTools(bin("ffmpeg"), bin("ffprobe"));
        if (!tools.available()) return;
        dir = Files.createTempDirectory("sotdam-media-test");
        video = dir.resolve("input.bin"); // 확장자 없는 이름(서버가 쓰는 이름과 같게)
        Process p = new ProcessBuilder(bin("ffmpeg"), "-hide_banner", "-loglevel", "error", "-y",
                "-f", "lavfi", "-i", "color=c=red:s=640x360:d=6:r=25",
                "-f", "lavfi", "-i", "color=c=green:s=640x360:d=8:r=25",
                "-f", "lavfi", "-i", "testsrc=s=640x360:d=6:r=25",
                "-f", "lavfi", "-i", "sine=f=440:d=20",
                "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0[v]", "-map", "[v]", "-map", "3",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-f", "mp4", video.toString())
                .redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD).start();
        assertThat(p.waitFor(120, TimeUnit.SECONDS)).isTrue();
        assertThat(p.exitValue()).isZero();
    }

    @AfterAll
    static void clean() { MediaTools.deleteTree(dir); }

    @Test
    void 실제_영상에서_길이_장면_소리를_뽑고_장면이_바뀐_곳을_고른다() throws Exception {
        assumeTrue(tools.available(), "ffmpeg 없음 — 건너뜀");
        byte[] head = java.util.Arrays.copyOf(Files.readAllBytes(video), 16);
        assertThat(RecipeExtractService.isVideo(head)).isTrue();

        MediaTools.Probe probe = tools.probe(video);
        assertThat(probe.durationSeconds()).isBetween(19.0, 21.0);
        assertThat(probe.hasVideo()).isTrue();
        assertThat(probe.hasAudio()).isTrue();

        Path frames = Files.createDirectory(dir.resolve("frames"));
        double fps = FrameSelector.candidateFps(probe.durationSeconds(), 120);
        List<Path> cands = tools.candidates(video, frames, fps, 1024);
        assertThat(cands.size()).isBetween(36, 44); // 초당 2장 × 20초
        Path last = tools.lastFrame(video, frames, 1024);
        assertThat(last).isNotNull();

        List<FrameSelector.Thumb> thumbs = new ArrayList<>();
        for (int i = 0; i < cands.size(); i++) thumbs.add(new FrameSelector.Thumb(i / fps, MediaTools.luma(cands.get(i))));
        thumbs.add(new FrameSelector.Thumb(probe.durationSeconds() - 1, MediaTools.luma(last)));
        List<Integer> pick = FrameSelector.select(thumbs, 8);
        assertThat(pick).hasSize(8).contains(thumbs.size() - 1);
        List<Double> secs = pick.stream().map(i -> thumbs.get(i).second()).toList();
        assertThat(secs).anyMatch(s -> s >= 5.5 && s <= 6.5);   // 빨강 → 초록
        assertThat(secs).anyMatch(s -> s >= 13.5 && s <= 14.5); // 초록 → 시험 화면

        Path audio = tools.audio(video, dir);
        assertThat(audio).isNotNull();
        assertThat(Files.size(audio)).isBetween(20_000L, 200_000L); // 20초 · 32kbps ≈ 80KB
    }
}
