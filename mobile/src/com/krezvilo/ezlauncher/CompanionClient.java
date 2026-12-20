package com.krezvilo.ezlauncher;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Masaüstü EZ LAUNCHER Companion sunucusuyla konuşan istemci.
 * Protokol: {t:'auth', pin} → {t:'auth', ok, snapshot}; {t:'get'}, {t:'notes:save', notes}.
 */
public class CompanionClient {
    public interface Callback {
        void onConnected();
        void onAuth(boolean ok, JSONObject snapshot, String error, int attemptsLeft);
        void onSnapshot(JSONObject snapshot);
        void onState(JSONObject state);
        void onShare(JSONObject share);
        void onNotes(JSONArray notes);
        void onSessions(JSONArray sessions);
        void onClosed(String reason);
        void onError(String message);
    }

    private final Callback callback;
    private WebSocketLite ws;
    private volatile boolean authed = false;
    private volatile boolean intentionalClose = false;
    private volatile int generation = 0;

    public CompanionClient(Callback callback) {
        this.callback = callback;
    }

    public void connect(final String host, final int port, final String pin) {
        final int gen = ++generation;
        authed = false;
        intentionalClose = false;
        WebSocketLite old = ws;
        ws = null;
        if (old != null) old.close();
        final String trimmedHost = host == null ? "" : host.trim();
        ws = new WebSocketLite(trimmedHost, port, "/", new WebSocketLite.Listener() {
            @Override
            public void onOpen() {
                if (gen != generation) return;
                callback.onConnected();
                try {
                    sendRaw(new JSONObject().put("t", "auth").put("pin", pin == null ? "" : pin.trim()));
                } catch (Exception err) {
                    callback.onError("PIN gönderilemedi");
                }
            }

            @Override
            public void onMessage(String text) {
                if (gen != generation) return;
                handleMessage(text);
            }

            @Override
            public void onClosed(String reason) {
                if (gen != generation) return;
                authed = false;
                if (!intentionalClose) callback.onClosed(reason);
            }

            @Override
            public void onError(String error) {
                if (gen != generation) return;
                if (!intentionalClose) callback.onError(error);
            }
        });
        new Thread(() -> {
            try {
                ws.connect();
            } catch (Exception err) {
                if (gen == generation && !intentionalClose) {
                    String message = err.getMessage() == null ? "Bağlanamadı" : err.getMessage();
                    callback.onError(message);
                }
            }
        }, "ez-ws-connect").start();
    }

    private void handleMessage(String text) {
        JSONObject msg;
        try { msg = new JSONObject(text); } catch (Exception err) { return; }
        String t = msg.optString("t", "");
        if ("auth".equals(t)) {
            boolean ok = msg.optBoolean("ok", false);
            authed = ok;
            JSONObject snapshot = ok ? msg.optJSONObject("snapshot") : null;
            callback.onAuth(ok, snapshot, msg.optString("error", ""), msg.optInt("attemptsLeft", 0));
        } else if ("snapshot".equals(t)) {
            JSONObject snapshot = msg.optJSONObject("snapshot");
            if (snapshot != null) callback.onSnapshot(snapshot);
        } else if ("state".equals(t)) {
            JSONObject state = msg.optJSONObject("state");
            if (state != null) callback.onState(state);
        } else if ("share".equals(t)) {
            JSONObject share = msg.optJSONObject("share");
            if (share != null) callback.onShare(share);
        } else if ("notes".equals(t)) {
            JSONArray notes = msg.optJSONArray("notes");
            if (notes != null) callback.onNotes(notes);
        } else if ("sessions".equals(t)) {
            JSONArray sessions = msg.optJSONArray("sessions");
            if (sessions != null) callback.onSessions(sessions);
        } else if ("error".equals(t)) {
            String error = msg.optString("error", "error");
            if ("auth-required".equals(error)) authed = false;
            callback.onError(error);
        }
    }

    private void sendRaw(JSONObject payload) {
        WebSocketLite socket = ws;
        if (socket != null) socket.send(payload.toString());
    }

    public boolean isAuthed() {
        return authed;
    }

    public void requestSnapshot() {
        if (!authed) return;
        try { sendRaw(new JSONObject().put("t", "get")); } catch (Exception ignored) { /* yok say */ }
    }

    public void saveNotes(JSONArray notes) {
        if (!authed) return;
        try {
            sendRaw(new JSONObject().put("t", "notes:save").put("notes", notes));
        } catch (Exception ignored) { /* yok say */ }
    }

    public void disconnect() {
        generation += 1;
        intentionalClose = true;
        authed = false;
        WebSocketLite socket = ws;
        ws = null;
        if (socket != null) socket.close();
    }
}
