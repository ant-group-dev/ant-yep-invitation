const YEP_GUEST = "Danh sách tham gia Tất niên";
// Trang thư mời trên GitHub Pages. Có thể ghi đè bằng mã INVITE_URL trong Sheet Thiết lập.
const YEP_INVITE_URL = "https://gala.ant-group.net/";

// ID Sheet nằm trong Script Properties (YEP_ID), không nằm trong mã nguồn.
// onOpen tự lưu ID của Sheet chứa script; cũng có thể đặt tay trong Cài đặt dự án.
function yepSs_() {
    const id = PropertiesService.getScriptProperties().getProperty("YEP_ID");
    const ss = id
        ? SpreadsheetApp.openById(id)
        : SpreadsheetApp.getActiveSpreadsheet();
    if (!ss)
        throw Error(
            "Chưa có YEP_ID trong Script Properties. Hãy mở Sheet một lần để script tự lưu.",
        );
    return ss;
}
function yepSheet_() {
    return yepSs_().getSheetByName(YEP_GUEST);
}
function onOpen() {
    try {
        const p = PropertiesService.getScriptProperties();
        const ss = SpreadsheetApp.getActiveSpreadsheet();
        if (ss && !p.getProperty("YEP_ID")) p.setProperty("YEP_ID", ss.getId());
    } catch (e) {
        console.warn("Không lưu được YEP_ID", e);
    }
    SpreadsheetApp.getUi()
        .createMenu("THƯ MỜI YEP")
        .addItem("Kiểm tra link thiết kế", "yepCheckAssets")
        .addItem("Tạo link thư mời", "yepGenerate")
        .addItem("Gửi email dòng đã chọn", "yepSendSelected")
        .addToUi();
}
function yepRows_() {
    const s = yepSheet_();
    if (!s) throw Error("Không tìm thấy Sheet khách mời");
    return s.getLastRow() < 4
        ? []
        : s.getRange(4, 1, s.getLastRow() - 3, 12).getDisplayValues();
}
function yepToken_(link) {
    return (String(link).match(/[?&]k=([a-f0-9]{64})(?:&|$)/i) || [])[1] || "";
}
function yepAdmin_() {
    const a = Session.getActiveUser().getEmail();
    const b = Session.getEffectiveUser().getEmail();
    if (!a || a !== b)
        throw Error(
            "Chỉ tài khoản triển khai được thực hiện thao tác quản trị.",
        );
}
function yepGenerate() {
    yepAdmin_();
    const url = String(yepConfig_().INVITE_URL || YEP_INVITE_URL).trim();
    if (!/^https:\/\/[^?#\s]+$/.test(url))
        throw Error("INVITE_URL trong Sheet Thiết lập phải là URL https, không có ? hoặc #");
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
        const s = yepSheet_();
        yepRows_().forEach((r, i) => {
            if (!r[1]) return;
            const k =
                yepToken_(r[7]) ||
                (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
            s.getRange(i + 4, 8).setValue(url + "?k=" + k);
            if (!r[8]) s.getRange(i + 4, 9).setValue("Chưa gửi");
        });
    } finally {
        lock.releaseLock();
    }
    SpreadsheetApp.getUi().alert("Đã tạo link thư mời.");
}
function yepFind_(k) {
    if (!/^[a-f0-9]{64}$/i.test(String(k)))
        throw Error("Link thư mời không hợp lệ.");
    const rows = yepRows_();
    const i = rows.findIndex((r) => yepToken_(r[7]) === k);
    if (i < 0 || !rows[i][1]) throw Error("Không tìm thấy thư mời.");
    return { r: rows[i], row: i + 4 };
}
function yepConfig_() {
    const s = yepSs_().getSheetByName("Thiết lập");
    if (!s) throw Error("Không tìm thấy Sheet Thiết lập");
    const o = {};
    if (s.getLastRow() < 2) return o;
    const range = s.getRange(2, 2, s.getLastRow() - 1, 2),
        values = range.getDisplayValues(),
        rich = range.getRichTextValues();
    values.forEach((r, i) => {
        const key = String(r[0])
            .normalize("NFKC")
            .replace(/[\u200B-\u200D\uFEFF]/g, "")
            .trim()
            .toUpperCase()
            .replace(/\s+/g, "_");
        if (!key) return;
        const rt = rich[i][1];
        const url =
            rt &&
            (rt.getLinkUrl() ||
                rt
                    .getRuns()
                    .map((run) => run.getLinkUrl())
                    .find(Boolean));
        const value = String(url || r[1] || "").trim();
        if (Object.prototype.hasOwnProperty.call(o, key))
            throw Error("Trùng mã thiết lập: " + key);
        o[key] = /^(link(?: ảnh| drive| nhạc)?|chưa có link)$/i.test(value)
            ? ""
            : value;
    });
    return o;
}
const YEP_MAX_ASSET = 12 * 1024 * 1024;
function yepInspectAsset_(input, encode, expected) {
    const u = String(input || "").trim();
    if (!u) return { ok: false, message: "Chưa có link" };
    const isDrive = /^https:\/\/(?:drive|docs)\.google\.com\//i.test(u);
    const idMatch = u.match(/\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/);
    const raw = /^[\w-]{20,}$/.test(u) ? u : "";
    if (!isDrive && !raw) {
        if (/^https:\/\//i.test(u))
            return {
                ok: true,
                external: true,
                data: u,
                message: "URL ngoài – cần kiểm tra trên web",
            };
        return { ok: false, message: "Không phải URL HTTPS hoặc ID file" };
    }
    const id = raw || (idMatch && idMatch[1]);
    if (!id)
        return {
            ok: false,
            message:
                "Không tách được ID file Drive (cần link file, không phải thư mục)",
        };
    try {
        const rk = u.match(/[?&]resourcekey=([^&#]+)/i);
        let f = rk
            ? DriveApp.getFileByIdAndResourceKey(id, decodeURIComponent(rk[1]))
            : DriveApp.getFileById(id);
        if (f.getMimeType() === "application/vnd.google-apps.shortcut") {
            const target = f.getTargetId(),
                key = f.getTargetResourceKey();
            f = key
                ? DriveApp.getFileByIdAndResourceKey(target, key)
                : DriveApp.getFileById(target);
        }
        const size = f.getSize(),
            name = f.getName();
        let type = f.getMimeType().toLowerCase();
        const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1];
        const types = {
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            webp: "image/webp",
            gif: "image/gif",
            mp3: "audio/mpeg",
            m4a: "audio/mp4",
            wav: "audio/wav",
            ogg: "audio/ogg",
        };
        if (type === "application/octet-stream" || type === "image/jpg")
            type = types[String(ext).toLowerCase()] || type;
        const info =
            name + " | " + (size / 1048576).toFixed(2) + " MB | " + type;
        if (
            !/^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|mp3|wav|ogg|mp4|x-wav))$/i.test(
                type,
            )
        )
            return { ok: false, message: "Định dạng không hỗ trợ: " + info };
        if (expected && !type.startsWith(expected + "/"))
            return { ok: false, message: "Sai loại tài nguyên: " + info };
        if (size > YEP_MAX_ASSET)
            return { ok: false, message: "Vượt 12 MB: " + info };
        let data = "";
        if (encode) {
            const bytes = f.getBlob().getBytes();
            if (bytes.length > YEP_MAX_ASSET)
                return {
                    ok: false,
                    message: "Vượt 12 MB khi đọc blob: " + info,
                };
            data = "data:" + type + ";base64," + Utilities.base64Encode(bytes);
        }
        return { ok: true, data, message: "Đọc được: " + info };
    } catch (e) {
        return { ok: false, message: "Lỗi Drive: " + String(e.message || e) };
    }
}
function yepAsset_(u) {
    const a = yepInspectAsset_(u, true);
    return a.ok ? a.data : "";
}
function yepGuestName_(r) {
    const name = String(r[1] || "").trim();
    const gender = String(r[11] || "")
        .trim()
        .normalize("NFC")
        .toLowerCase();
    if (!name || /^(mr|ms|mrs)\.?\s/i.test(name)) return name;
    return (gender === "nam" ? "Mr. " : gender === "nữ" ? "Ms. " : "") + name;
}
// Web App giờ chỉ là API JSON cho trang GitHub Pages:
//   ?api=1&k=<mã>             → dữ liệu khách (kèm sẵn logo để bìa hiện ngay)
//   ?api=1&k=<mã>&asset=<KEY> → data URL của một tài nguyên (avatar, nhạc, …)
// Link cũ dạng .../exec?k=<mã> được chuyển sang trang mới.
function doGet(e) {
    const p = (e && e.parameter) || {};
    const k = String(p.k || "");
    if (!p.api) return yepRedirect_(k);
    try {
        const data = p.asset ? yepLoadAsset(k, String(p.asset)) : yepPayload_(k);
        return yepJson_({ ok: true, data });
    } catch (err) {
        console.error(err);
        return yepJson_({ ok: false, error: String(err.message || err) });
    }
}
function yepJson_(o) {
    return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(
        ContentService.MimeType.JSON,
    );
}
function yepRedirect_(k) {
    let url = YEP_INVITE_URL;
    try {
        url = String(yepConfig_().INVITE_URL || url).trim();
    } catch (e) {}
    if (/^[a-f0-9]{64}$/i.test(k)) url += "?k=" + k;
    const safe = url.replace(/[&<>"']/g, (ch) => "&#" + ch.charCodeAt(0) + ";");
    return HtmlService.createHtmlOutput(
        '<p style="font:16px sans-serif;text-align:center;margin-top:40vh">' +
            'Thư mời đã chuyển sang địa chỉ mới.<br><br><a href="' + safe +
            '" target="_top">Mở thư mời</a></p>' +
            "<script>try{window.top.location.href=" + JSON.stringify(url).replace(/</g, "\\u003c") +
            "}catch(e){}</script>",
    )
        .setTitle("ANT GROUP | Year End Party 2026")
        .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
const YEP_LOGO_KEYS = [
    "LOGO_ANT_GROUP",
    "LOGO_ANT_EDU",
    "LOGO_BETA_MUSIC",
    "LOGO_ENVELOPE_SEAL",
];
// Logo giống nhau cho mọi khách: cache 1 giờ, khóa theo link nên đổi link là làm mới ngay.
function yepCachedLogo_(key, input) {
    const cache = CacheService.getScriptCache();
    const id =
        "logo:" +
        Utilities.base64EncodeWebSafe(
            Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key + "|" + input),
        );
    const hit = cache.get(id);
    if (hit) return hit;
    const a = yepInspectAsset_(input, true, "image");
    if (!a.ok) return "";
    if (a.data.length < 100000) cache.put(id, a.data, 3600);
    return a.data;
}
function yepPayload_(k) {
    const { r } = yepFind_(k),
        c = yepConfig_(),
        assets = {};
    assets.MAP_URL = /^https:\/\//i.test(c.MAP_URL || "") ? c.MAP_URL : "";
    const keys = [
        "PAGE_COVER",
        "PAGE_INVITATION",
        "PAGE_EVENT",
        "PAGE_AGENDA",
        "PAGE_SEATING",
        "SEATING_MAP",
        "PAGE_THANKYOU",
        "BACKGROUND_MUSIC",
        "LOGO_ANT_GROUP",
        "LOGO_ANT_EDU",
        "LOGO_BETA_MUSIC",
        "LOGO_ENVELOPE_SEAL",
    ];
    const available = keys.filter(
        (x) =>
            c[x] &&
            (/^https:\/\//i.test(c[x]) || /^[\w-]{20,}$/.test(c[x])),
    );
    if (r[6]) available.push("AVATAR");
    YEP_LOGO_KEYS.forEach((key) => {
        if (!available.includes(key)) return;
        try {
            const v = yepCachedLogo_(key, c[key]);
            if (v) assets[key] = v;
        } catch (err) {
            console.warn(key, err);
        }
    });
    return {
        k,
        name: r[1],
        displayName: yepGuestName_(r),
        title: r[2],
        company: r[5],
        avatar: "",
        assets,
        available,
    };
}
function yepLoadAsset(k, key) {
    const { r } = yepFind_(k);
    const allowed = [
        "PAGE_COVER",
        "PAGE_INVITATION",
        "PAGE_EVENT",
        "PAGE_AGENDA",
        "PAGE_SEATING",
        "SEATING_MAP",
        "PAGE_THANKYOU",
        "BACKGROUND_MUSIC",
        "AVATAR",
        "LOGO_ANT_GROUP",
        "LOGO_ANT_EDU",
        "LOGO_BETA_MUSIC",
        "LOGO_ENVELOPE_SEAL",
    ];
    if (!allowed.includes(key)) throw Error("Tài nguyên không hợp lệ");
    const input = key === "AVATAR" ? r[6] : yepConfig_()[key];
    const a = yepInspectAsset_(
        input,
        true,
        key === "BACKGROUND_MUSIC" ? "audio" : "image",
    );
    if (!a.ok) throw Error(key + ": " + a.message);
    return a.data;
}
function yepSendSelected() {
    yepAdmin_();
    const ui = SpreadsheetApp.getUi(),
        s = SpreadsheetApp.getActiveSheet();
    if (s.getName() !== YEP_GUEST)
        throw Error("Chọn dòng trong Sheet khách mời");
    const range = s.getActiveRange();
    const start = Math.max(4, range.getRow()),
        end = Math.min(s.getLastRow(), range.getLastRow());
    if (start > end) return;
    if (
        ui.alert(
            "Gửi thư mời",
            "Gửi email thật đến các dòng đã chọn, bỏ qua dòng đã gửi?",
            ui.ButtonSet.YES_NO,
        ) !== ui.Button.YES
    )
        return;
    const l = LockService.getScriptLock();
    l.waitLock(30000);
    let sent = 0,
        failed = 0;
    try {
        for (let i = start; i <= end; i++) {
            const r = s.getRange(i, 1, 1, 12).getDisplayValues()[0];
            if (!r[1] || r[8] === "Đã gửi") continue;
            if (!r[4] || !yepToken_(r[7])) {
                s.getRange(i, 9).setValue("Lỗi gửi");
                failed++;
                continue;
            }
            if (MailApp.getRemainingDailyQuota() < 1) break;
            try {
                MailApp.sendEmail({
                    to: r[4],
                    subject: "ANT GROUP | Thư mời Year End Party 2026",
                    body:
                        "Trân trọng kính mời " +
                        yepGuestName_(r) +
                        " tham dự Year End Party 2026 – RISE BEYOND.\n17:00 – 22:00, Thứ Sáu 08/01/2027\nThanh Thủy Palace – CT1B, 609 Trương Định\nMở thư mời: " +
                        r[7],
                    name: "ANT GROUP",
                });
                s.getRange(i, 9).setValue("Đã gửi").setBackground("#dcfce7");
                sent++;
            } catch (e) {
                s.getRange(i, 9).setValue("Lỗi gửi").setBackground("#fee2e2");
                failed++;
            }
        }
    } finally {
        l.releaseLock();
    }
    ui.alert("Đã gửi: " + sent + " | Lỗi: " + failed);
}
function yepCheckAssets() {
    yepAdmin_();
    const c = yepConfig_();
    const keys = [
        "PAGE_COVER",
        "PAGE_INVITATION",
        "PAGE_EVENT",
        "PAGE_AGENDA",
        "PAGE_SEATING",
        "SEATING_MAP",
        "PAGE_THANKYOU",
        "BACKGROUND_MUSIC",
        "LOGO_ANT_GROUP",
        "LOGO_ANT_EDU",
        "LOGO_BETA_MUSIC",
        "LOGO_ENVELOPE_SEAL",
        "MAP_URL",
    ];
    const out = keys.map((k) => {
        if (k === "MAP_URL")
            return (
                k +
                ": " +
                (/^https:\/\//i.test(c[k] || "")
                    ? "Đã nhập URL"
                    : "Chưa có URL hợp lệ")
            );
        const expected = k === "BACKGROUND_MUSIC" ? "audio" : "image";
        const a = yepInspectAsset_(c[k], false, expected);
        return (
            k +
            ": " +
            a.message +
            (k === "PAGE_THANKYOU"
                ? " (ảnh trang cuối, ô C8 theo bố cục hiện tại)"
                : "")
        );
    });
    SpreadsheetApp.getUi().alert(out.join("\n"));
}
