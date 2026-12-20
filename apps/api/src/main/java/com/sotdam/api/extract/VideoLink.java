package com.sotdam.api.extract;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 영상 공유 링크 알아보기(순수 로직). 영상 자체는 내려받지 않는다 — 공개된 제목 · 설명란 · 대표 이미지만 읽는다.
 *  YOUTUBE: watch?v= · youtu.be/ · /shorts/ · /live/ · /embed/ · m. · music.
 *  TIKTOK:  /@사용자/video/숫자 · vm. · vt. 짧은 링크
 *  INSTAGRAM: /reel/ · /reels/ · /p/ · /tv/
 */
public final class VideoLink {
    private VideoLink() {}

    public record Parsed(String platform, String id, String canonicalUrl) {}

    private static final Pattern YT_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    private static final Pattern TT_VIDEO = Pattern.compile("^/@[^/]+/(?:video|photo)/(\\d{8,25})");
    private static final Pattern IG_POST = Pattern.compile("^/(?:reel|reels|p|tv)/([A-Za-z0-9_-]{5,40})");

    /** 영상 링크가 아니면 null */
    public static Parsed parse(String raw) {
        if (raw == null || raw.isBlank() || raw.length() > 2000) return null;
        URI u;
        try { u = URI.create(raw.trim()); } catch (Exception e) { return null; }
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https") || u.getHost() == null) return null;
        String host = u.getHost().toLowerCase(Locale.ROOT);
        if (host.startsWith("www.")) host = host.substring(4);
        String path = u.getPath() == null ? "" : u.getPath();

        if (host.equals("youtu.be")) {
            String id = path.replaceFirst("^/", "").split("/")[0];
            return YT_ID.matcher(id).matches() ? yt(id) : null;
        }
        if (Set.of("youtube.com", "m.youtube.com", "music.youtube.com").contains(host)) {
            if (path.equals("/watch")) {
                String id = query(u.getRawQuery(), "v");
                return id != null && YT_ID.matcher(id).matches() ? yt(id) : null;
            }
            Matcher m = Pattern.compile("^/(?:shorts|live|embed|v)/([A-Za-z0-9_-]{11})").matcher(path);
            return m.find() ? yt(m.group(1)) : null;
        }
        if (host.equals("tiktok.com") || host.equals("m.tiktok.com")) {
            Matcher m = TT_VIDEO.matcher(path);
            return m.find() ? new Parsed("TIKTOK", m.group(1), "https://www.tiktok.com" + path.replaceFirst("/$", "")) : null;
        }
        if (host.equals("vm.tiktok.com") || host.equals("vt.tiktok.com")) {
            String code = path.replaceFirst("^/", "").split("/")[0];
            return code.matches("[A-Za-z0-9]{5,20}") ? new Parsed("TIKTOK", code, "https://" + host + "/" + code + "/") : null;
        }
        if (host.equals("instagram.com") || host.equals("m.instagram.com")) {
            Matcher m = IG_POST.matcher(path);
            return m.find() ? new Parsed("INSTAGRAM", m.group(1), "https://www.instagram.com/reel/" + m.group(1) + "/") : null;
        }
        return null;
    }

    private static Parsed yt(String id) { return new Parsed("YOUTUBE", id, "https://www.youtube.com/watch?v=" + id); }

    static String query(String rawQuery, String key) {
        if (rawQuery == null) return null;
        for (String kv : rawQuery.split("&")) {
            int i = kv.indexOf('=');
            if (i > 0 && kv.substring(0, i).equals(key)) return kv.substring(i + 1);
        }
        return null;
    }

    private static final Pattern URL = Pattern.compile("https?://[^\\s<>\"'()\\[\\]]+", Pattern.CASE_INSENSITIVE);
    /** 레시피가 있을 리 없는 링크(영상 · SNS · 쇼핑 · 짧은 주소) */
    private static final List<String> SKIP_HOSTS = List.of("youtube.com", "youtu.be", "tiktok.com", "instagram.com", "facebook.com", "fb.com", "twitter.com",
            "x.com", "threads.net", "linktr.ee", "bit.ly", "goo.gl", "t.co", "open.kakao.com", "pf.kakao.com", "coupang.com", "link.coupang.com",
            "smartstore.naver.com", "brand.naver.com", "amazon.com", "amzn.to", "discord.gg", "patreon.com", "spotify.com", "apple.com");

    /** 설명란 속 링크 중 레시피 페이지일 수 있는 것(최대 max 개, 나온 순서) */
    public static List<String> recipeLinks(String description, int max) {
        List<String> out = new ArrayList<>();
        if (description == null) return out;
        Matcher m = URL.matcher(description);
        while (m.find() && out.size() < max) {
            String url = m.group().replaceAll("[.,;:!?…]+$", "");
            String host;
            try { host = URI.create(url).getHost(); } catch (Exception e) { continue; }
            if (host == null) continue;
            String h = host.toLowerCase(Locale.ROOT).replaceFirst("^(www|m)\\.", "");
            boolean skip = SKIP_HOSTS.stream().anyMatch(s -> h.equals(s) || h.endsWith("." + s));
            if (!skip && !out.contains(url)) out.add(url);
        }
        return out;
    }

    /** 대표 이미지를 받아도 되는 곳(플랫폼 이미지 서버만) */
    public static boolean thumbnailHostAllowed(String url) {
        try {
            String h = URI.create(url).getHost().toLowerCase(Locale.ROOT);
            return h.endsWith("ytimg.com") || h.endsWith("ggpht.com") || h.contains("tiktokcdn") || h.endsWith("ibyteimg.com")
                    || h.endsWith("cdninstagram.com") || h.endsWith("fbcdn.net");
        } catch (Exception e) {
            return false;
        }
    }
}
