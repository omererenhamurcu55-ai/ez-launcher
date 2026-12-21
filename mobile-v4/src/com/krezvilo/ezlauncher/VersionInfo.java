package com.krezvilo.ezlauncher;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Minecraft sürüm JSON modeli (EZ LAUNCHER Mobil).
 * Mojang version json'undaki alanları ve inheritsFrom zincirini tutar.
 */
public class VersionInfo {
    public String id;
    public String type;
    public String inheritsFrom;
    public String assets;
    public String mainClass;
    public String minecraftArguments;
    public JSONObject assetIndex;
    public JSONObject javaVersion;
    public JSONObject clientDownload;
    public JSONObject logging;
    public List<JSONObject> libraries = new ArrayList<>();
    /** Ham arguments.game / arguments.jvm girdileri (kural nesneleri dahil). */
    public JSONArray gameArgEntries = new JSONArray();
    public JSONArray jvmArgEntries = new JSONArray();
    /** inheritsFrom zincirindeki her sürümün ham JSON'u (id -> json). */
    public Map<String, String> chainJson = new LinkedHashMap<>();

    public static VersionInfo parse(String json) throws org.json.JSONException {
        VersionInfo vi = new VersionInfo();
        JSONObject obj = new JSONObject(json);
        vi.id = optString(obj, "id");
        vi.type = optString(obj, "type");
        vi.inheritsFrom = optString(obj, "inheritsFrom");
        vi.assets = optString(obj, "assets");
        vi.mainClass = optString(obj, "mainClass");
        vi.minecraftArguments = optString(obj, "minecraftArguments");
        if (obj.has("assetIndex") && !obj.isNull("assetIndex")) vi.assetIndex = obj.getJSONObject("assetIndex");
        if (obj.has("javaVersion") && !obj.isNull("javaVersion")) vi.javaVersion = obj.getJSONObject("javaVersion");
        if (obj.has("logging") && !obj.isNull("logging")) vi.logging = obj.getJSONObject("logging");
        if (obj.has("downloads") && !obj.isNull("downloads")) {
            JSONObject downloads = obj.getJSONObject("downloads");
            if (downloads.has("client") && !downloads.isNull("client")) vi.clientDownload = downloads.getJSONObject("client");
        }
        if (obj.has("libraries") && !obj.isNull("libraries")) {
            JSONArray libs = obj.getJSONArray("libraries");
            for (int i = 0; i < libs.length(); i++) {
                JSONObject lib = libs.optJSONObject(i);
                if (lib != null) vi.libraries.add(lib);
            }
        }
        if (obj.has("arguments") && !obj.isNull("arguments")) {
            JSONObject args = obj.getJSONObject("arguments");
            if (args.has("game") && !args.isNull("game")) vi.gameArgEntries = args.getJSONArray("game");
            if (args.has("jvm") && !args.isNull("jvm")) vi.jvmArgEntries = args.getJSONArray("jvm");
        }
        return vi;
    }

    private static String optString(JSONObject obj, String key) throws org.json.JSONException {
        return obj == null || !obj.has(key) || obj.isNull(key) ? null : obj.getString(key);
    }

    /** İki argüman dizisini birleştirir (önce a, sonra b). */
    public static JSONArray concatArgs(JSONArray a, JSONArray b) {
        JSONArray out = new JSONArray();
        if (a != null) {
            for (int i = 0; i < a.length(); i++) out.put(a.opt(i));
        }
        if (b != null) {
            for (int i = 0; i < b.length(); i++) out.put(b.opt(i));
        }
        return out;
    }

    /** Sürümün ihtiyaç duyduğu Java ana sürümü (varsayılan 8). */
    public int javaMajor() {
        if (javaVersion == null) return 8;
        if (javaVersion.has("component") && "jre-legacy".equals(javaVersion.optString("component"))) return 8;
        return javaVersion.optInt("majorVersion", 8);
    }
}
