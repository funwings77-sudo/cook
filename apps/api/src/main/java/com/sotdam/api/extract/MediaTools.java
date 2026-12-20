package com.sotdam.api.extract;

import com.sotdam.api.common.ApiException;
import com.sotdam.api.common.Json;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * ffmpeg · ffprobe 로 영상에서 장면 그림과 소리를 뽑는다(서버에 ffmpeg 가 있어야 한다 — deploy/gcp/setup.sh 가 설치).
 * 사용자가 올린 파일 이름은 쓰지 않고 서버가 만든 임시 경로만 명령에 넣는다. 명령마다 시간 제한을 둔다.
 */
@Component
public class MediaTools {
    private static final Logger log = LoggerFactory.getLogger(MediaTools.class);

    private final String ffmpeg;
    private final String ffprobe;
    private volatile Boolean available;

    public MediaTools(@Value("${sotdam.extract.ffmpeg:ffmpeg}") String ffmpeg, @Value("${sotdam.extract.ffprobe:ffprobe}") String ffprobe) {
        this.ffmpeg = ffmpeg;
        this.ffprobe = ffprobe;
    }

    /** ffmpeg · ffprobe 가 있는지(처음 한 번 확인) */
    public boolean available() {
        Boolean a = available;
        if (a == null) {
            a = runQuiet(List.of(ffmpeg, "-hide_banner", "-version"), 10) && runQuiet(List.of(ffprobe, "-hide_banner", "-version"), 10);
            available = a;
            if (!a) log.warn("ffmpeg/ffprobe 를 찾지 못해 영상으로 레시피 가져오기를 끕니다");
        }
        return a;
    }

    public record Probe(double durationSeconds, boolean hasVideo, boolean hasAudio) {}

    public Probe probe(Path video) throws IOException, InterruptedException {
        Path out = Files.createTempFile(video.getParent(), "probe", ".json");
        int code = run(List.of(ffprobe, "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", video.toString()), out, 30);
        if (code != 0) throw ApiException.invalid("영상을 열 수 없어요. 휴대폰으로 찍은 mp4·mov 영상을 올려 주세요");
        JsonNode n = Json.MAPPER.readTree(Files.readString(out));
        double d = n.path("format").path("duration").asDouble(0);
        boolean v = false, a = false;
        for (JsonNode s : n.path("streams")) {
            String t = s.path("codec_type").asText("");
            if ("video".equals(t)) v = true;
            if ("audio".equals(t)) a = true;
        }
        return new Probe(d, v, a);
    }

    /** 일정 간격(fps)으로 장면 후보를 width 너비 jpg 로 뽑는다. 돌려주는 목록은 시간 순 */
    public List<Path> candidates(Path video, Path dir, double fps, int width) throws IOException, InterruptedException {
        int code = run(List.of(ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-i", video.toString(),
                "-vf", String.format(java.util.Locale.ROOT, "fps=%.4f,scale='min(%d,iw)':-2", fps, width), "-q:v", "3", dir.resolve("c_%04d.jpg").toString()), null, 300);
        if (code != 0) throw ApiException.invalid("영상에서 장면을 뽑지 못했어요. 다른 영상으로 해 주세요");
        try (Stream<Path> s = Files.list(dir)) {
            return s.filter(p -> p.getFileName().toString().matches("c_\\d+\\.jpg")).sorted().toList();
        }
    }

    /** 마지막 장면(완성 모습). 영상이 아주 짧거나 실패하면 null */
    public Path lastFrame(Path video, Path dir, int width) throws IOException, InterruptedException {
        Path out = dir.resolve("last.jpg");
        int code = run(List.of(ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-sseof", "-1.5", "-i", video.toString(),
                "-frames:v", "1", "-update", "1", "-vf", "scale='min(" + width + ",iw)':-2", "-q:v", "3", out.toString()), null, 60);
        return code == 0 && Files.exists(out) && Files.size(out) > 0 ? out : null;
    }

    /** 말 받아 적기용 소리: 한 채널 16kHz 32kbps mp3(15분 ≈ 3.6MB) */
    public Path audio(Path video, Path dir) throws IOException, InterruptedException {
        Path out = dir.resolve("audio.mp3");
        int code = run(List.of(ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-i", video.toString(),
                "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", "-f", "mp3", out.toString()), null, 180);
        return code == 0 && Files.exists(out) && Files.size(out) > 1000 ? out : null;
    }

    /** 장면 비교용 작은 흑백 그림(32×18 밝기) */
    public static int[] luma(BufferedImage img) {
        int w = 32, h = 18;
        BufferedImage small = new BufferedImage(w, h, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = small.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.drawImage(img, 0, 0, w, h, null);
        g.dispose();
        int[] out = new int[w * h];
        small.getRaster().getPixels(0, 0, w, h, out);
        return out;
    }

    public static int[] luma(Path jpg) throws IOException {
        BufferedImage img = ImageIO.read(jpg.toFile());
        return img == null ? new int[0] : luma(img);
    }

    /**
     * 장면 비교용 작은 색 그림(16×9 · 칸마다 Cb, Cr 두 값). 밝기는 같고 색만 바뀌는 장면(예: 양념이 들어가 색이 변함)을 잡는다.
     * 흑백만 보면 빨강(밝기 76)과 초록(75)처럼 다른 장면을 같은 장면으로 본다.
     */
    public static int[] chroma(BufferedImage img) {
        int w = 16, h = 9;
        BufferedImage small = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = small.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.drawImage(img, 0, 0, w, h, null);
        g.dispose();
        int[] out = new int[w * h * 2];
        for (int y = 0, k = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int rgb = small.getRGB(x, y), r = (rgb >> 16) & 255, gr = (rgb >> 8) & 255, b = rgb & 255;
            out[k++] = (int) Math.round(128 - 0.168736 * r - 0.331264 * gr + 0.5 * b);
            out[k++] = (int) Math.round(128 + 0.5 * r - 0.418688 * gr - 0.081312 * b);
        }
        return out;
    }

    /** 한 장면을 한 번만 읽어 흑백 · 색 요약을 함께 만든다 */
    public static FrameSelector.Thumb thumb(double second, Path jpg) throws IOException {
        BufferedImage img = ImageIO.read(jpg.toFile());
        return img == null ? new FrameSelector.Thumb(second, new int[0]) : new FrameSelector.Thumb(second, luma(img), chroma(img));
    }

    /** 임시 폴더 통째로 지우기 */
    public static void deleteTree(Path dir) {
        if (dir == null || !Files.exists(dir)) return;
        try (Stream<Path> s = Files.walk(dir)) {
            List<Path> all = new ArrayList<>(s.toList());
            java.util.Collections.reverse(all);
            for (Path p : all) Files.deleteIfExists(p);
        } catch (IOException e) {
            log.warn("임시 폴더를 지우지 못함: {}", e.getClass().getSimpleName());
        }
    }

    private boolean runQuiet(List<String> cmd, int timeoutSeconds) {
        try { return run(cmd, null, timeoutSeconds) == 0; }
        catch (IOException e) { return false; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); return false; }
    }

    /** 명령 실행. stdout 은 out(없으면 버림), stderr 는 버린다. 시간을 넘기면 끈다 */
    private static int run(List<String> cmd, Path out, int timeoutSeconds) throws IOException, InterruptedException {
        ProcessBuilder pb = new ProcessBuilder(cmd);
        pb.redirectError(ProcessBuilder.Redirect.DISCARD);
        pb.redirectOutput(out == null ? ProcessBuilder.Redirect.DISCARD : ProcessBuilder.Redirect.to(out.toFile()));
        pb.redirectInput(ProcessBuilder.Redirect.PIPE);
        Process p = pb.start();
        p.getOutputStream().close();
        if (!p.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
            p.destroyForcibly();
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION", "영상이 너무 길거나 무거워 읽지 못했어요");
        }
        return p.exitValue();
    }
}
