package com.sotdam.api.notify;

import java.util.Locale;
import java.util.Map;

/**
 * 한국어가 아닌 기기에 보내는 푸시 글(2026-12-08). 알림 문장 전체를 서버에서 옮기지 않고,
 * 그 말로 된 짧은 안내만 보낸다 — 자세한 글은 앱 알림함이 화면 언어로 보여 준다(틀 + 값).
 */
final class PushText {
    private PushText() {}

    private static final Map<String, String[]> TEXT = Map.ofEntries(
            Map.entry("en", new String[]{"You have a new notification", "Open the app to see the details."}),
            Map.entry("ja", new String[]{"新しいお知らせがあります", "アプリを開いて詳細を確認してください。"}),
            Map.entry("zh", new String[]{"您有一条新通知", "打开应用查看详情。"}),
            Map.entry("es", new String[]{"Tienes una notificación nueva", "Abre la app para ver los detalles."}),
            Map.entry("fr", new String[]{"Vous avez une nouvelle notification", "Ouvrez l'application pour voir les détails."}),
            Map.entry("it", new String[]{"Hai una nuova notifica", "Apri l'app per vedere i dettagli."}),
            Map.entry("de", new String[]{"Du hast eine neue Benachrichtigung", "Öffne die App, um die Details zu sehen."}),
            Map.entry("pt", new String[]{"Você tem uma nova notificação", "Abra o app para ver os detalhes."}),
            Map.entry("ru", new String[]{"У вас новое уведомление", "Откройте приложение, чтобы посмотреть подробности."}),
            Map.entry("tr", new String[]{"Yeni bir bildiriminiz var", "Ayrıntıları görmek için uygulamayı açın."}),
            Map.entry("th", new String[]{"คุณมีการแจ้งเตือนใหม่", "เปิดแอปเพื่อดูรายละเอียด"}),
            Map.entry("zh-Hant", new String[]{"您有一則新通知", "開啟 App 查看詳細內容。"}),
            Map.entry("hi", new String[]{"आपके लिए एक नई सूचना है", "विवरण देखने के लिए ऐप खोलें।"}),
            Map.entry("fil", new String[]{"May bago kang notification", "Buksan ang app para makita ang detalye."}));

    /** "en-US" · "EN" → "en". ko이거나 모르는 말이면 null(= 한국어) */
    static String normalize(String locale) {
        if (locale == null || locale.isBlank()) return null;
        String l = com.sotdam.api.ai.AiLang.ofTag(locale.trim().split("[,;]")[0]);
        return l != null && TEXT.containsKey(l) ? l : null;
    }

    static String title(String locale) { return TEXT.getOrDefault(locale, TEXT.get("en"))[0]; }
    static String body(String locale) { return TEXT.getOrDefault(locale, TEXT.get("en"))[1]; }
}
