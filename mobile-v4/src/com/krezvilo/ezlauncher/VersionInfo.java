package com.krezvilo.ezlauncher;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Minecraft sÃƒÂ¼rÃƒÂ¼m JSON'Ã„Â± (version json) basit modeli.
 */
public class VersionInfo {
    public String id;
    public String type;
    public String inheritsFrom;
    public String assets;
    public JSONObject assetIndex;
    public JSONObject javaVersion;
    public JSONObject clientDownload;
    public java.util.List<JSONObject> libraries = new java.util.ArrayList<>();
    public java.util.List<String> gameArgs = new java.util.ArrayList<>();
    public java.util.List<String> jvmArgs = new java.util.ArrayList<>();
    public JSONObject logging;

    public static VersionInfo parse(String json) throws org.json.JSONException {
        VersionInfo vi = new VersionInfo();
        JSONObject obj = new JSONObject(json);
        vi.id = optString(obj, "id");
        vi.type = optString(obj, "type");
        vi.inheritsFrom = optString(obj, "inheritsFrom");
        vi.assets = optString(obj, "assets");
        if (obj.has("assetIndex")) vi.assetIndex = obj.getJSONObject("assetIndex");
        if (obj.has("javaVersion")) vi.javaVersion = obj.getJSONObject("javaVersion");
        if (obj.has("downloads")) {
            JSONObject downloads = obj.getJSONObject("downloads");
            if (downloads.has("client")) vi.clientDownload = downloads.getJSONObject("client");
        }
        if (obj.has("libraries")) {
            JSONArray libs = obj.getJSONArray("libraries");
            for (int i = 0; i < libs.length(); i++) {
                vi.libraries.add(libs.getJSONObject(i));
            }
        }
        if (obj.has("arguments")) {
            JSONObject args = obj.getJSONObject("arguments");
            if (args.has("game")) vi.gameArgs = stringArray(args.getJSONArray("game"));
            if (args.has("jvm")) vi.jvmArgs = stringArray(args.getJSONArray("jvm"));
        }
        if (obj.has("logging")) vi.logging = obj.getJSONObject("logging");
        return vi;
    }

    private static String optString(JSONObject obj, String key) throws org.json.JSONException {
        return obj == null || !obj.has(key) || obj.isNull(key) ? null : obj.getString(key);
    }

    private static java.util.List<String> stringArray(JSONArray arr) throws org.json.JSONException {
        java.util.List<String> out = new java.util.ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            out.add(arr.getString(i));
        }
        return out;
    }
}


