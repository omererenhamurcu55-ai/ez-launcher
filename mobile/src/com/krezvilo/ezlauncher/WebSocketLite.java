package com.krezvilo.ezlauncher;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Bağımlılıksız, küçük bir RFC 6455 WebSocket istemcisi (ws://).
 * Yalnızca yerel ağdaki Companion sunucusuna bağlanmak için kullanılır.
 */
public class WebSocketLite {
    public interface Listener {
        void onOpen();
        void onMessage(String text);
        void onClosed(String reason);
        void onError(String error);
    }

    private static final int MAX_FRAME_BYTES = 512 * 1024;

    private final String host;
    private final int port;
    private final String path;
    private final Listener listener;
    private Socket socket;
    private InputStream in;
    private OutputStream out;
    private volatile boolean closed;
    private Thread readerThread;

    public WebSocketLite(String host, int port, String path, Listener listener) {
        this.host = host;
        this.port = port;
        this.path = path == null || path.isEmpty() ? "/" : path;
        this.listener = listener;
    }

    public void connect() throws IOException {
        socket = new Socket();
        socket.connect(new InetSocketAddress(host, port), 6000);
        socket.setTcpNoDelay(true);
        in = socket.getInputStream();
        out = socket.getOutputStream();

        byte[] nonce = new byte[16];
        new SecureRandom().nextBytes(nonce);
        String key = Base64.getEncoder().encodeToString(nonce);
        String request = "GET " + path + " HTTP/1.1\r\n"
                + "Host: " + host + ":" + port + "\r\n"
                + "Upgrade: websocket\r\n"
                + "Connection: Upgrade\r\n"
                + "Sec-WebSocket-Key: " + key + "\r\n"
                + "Sec-WebSocket-Version: 13\r\n"
                + "\r\n";
        out.write(request.getBytes(StandardCharsets.UTF_8));
        out.flush();

        ByteArrayOutputStream header = new ByteArrayOutputStream();
        int state = 0;
        while (state < 4) {
            int b = in.read();
            if (b < 0) throw new EOFException("Sunucu bağlantıyı kapattı.");
            header.write(b);
            if (header.size() > 16384) throw new IOException("Geçersiz WebSocket yanıtı.");
            if (state == 0 && b == '\r') state = 1;
            else if (state == 1 && b == '\n') state = 2;
            else if (state == 2 && b == '\r') state = 3;
            else if (state == 3 && b == '\n') state = 4;
            else state = (b == '\r') ? 1 : 0;
        }
        String head = header.toString("ISO-8859-1");
        String statusLine = head.split("\r\n", 2)[0];
        if (!statusLine.contains(" 101")) {
            throw new IOException("WebSocket el sıkışması reddedildi: " + statusLine);
        }
        readerThread = new Thread(this::readLoop, "ez-ws-reader");
        readerThread.setDaemon(true);
        readerThread.start();
        if (listener != null) listener.onOpen();
    }

    public void send(String text) {
        if (closed) return;
        try {
            byte[] payload = text.getBytes(StandardCharsets.UTF_8);
            synchronized (this) {
                writeFrame(0x1, payload);
            }
        } catch (IOException err) {
            closeQuietly();
            if (listener != null) listener.onError(err.getMessage() == null ? "Gönderilemedi" : err.getMessage());
        }
    }

    public void close() {
        if (closed) return;
        closed = true;
        try {
            synchronized (this) {
                if (out != null) writeFrame(0x8, new byte[0]);
            }
        } catch (Exception ignored) { /* yok say */ }
        closeQuietly();
        if (listener != null) listener.onClosed("closed");
    }

    private void closeQuietly() {
        closed = true;
        try { if (socket != null) socket.close(); } catch (IOException ignored) { /* yok say */ }
    }

    private void writeFrame(int opcode, byte[] payload) throws IOException {
        ByteArrayOutputStream frame = new ByteArrayOutputStream(payload.length + 14);
        frame.write(0x80 | (opcode & 0x0f));
        int len = payload.length;
        if (len < 126) {
            frame.write(0x80 | len);
        } else if (len <= 0xffff) {
            frame.write(0x80 | 126);
            frame.write((len >>> 8) & 0xff);
            frame.write(len & 0xff);
        } else {
            frame.write(0x80 | 127);
            long l = len;
            for (int i = 7; i >= 0; i--) frame.write((int) ((l >>> (8 * i)) & 0xff));
        }
        byte[] mask = new byte[4];
        new SecureRandom().nextBytes(mask);
        frame.write(mask, 0, 4);
        for (int i = 0; i < len; i++) frame.write(payload[i] ^ mask[i & 3]);
        out.write(frame.toByteArray());
        out.flush();
    }

    private void readLoop() {
        String closeReason = "closed";
        try {
            ByteArrayOutputStream fragments = new ByteArrayOutputStream();
            int fragmentOpcode = -1;
            while (!closed) {
                int b0 = in.read();
                if (b0 < 0) break;
                int b1 = in.read();
                if (b1 < 0) break;
                boolean fin = (b0 & 0x80) != 0;
                int opcode = b0 & 0x0f;
                boolean masked = (b1 & 0x80) != 0;
                long len = b1 & 0x7f;
                if (len == 126) {
                    len = ((long) readByte() << 8) | readByte();
                } else if (len == 127) {
                    len = 0;
                    for (int i = 0; i < 8; i++) len = (len << 8) | readByte();
                }
                if (len < 0 || len > MAX_FRAME_BYTES) throw new IOException("Çerçeve çok büyük.");
                byte[] mask = null;
                if (masked) {
                    mask = new byte[4];
                    readFully(mask, 0, 4);
                }
                byte[] payload = new byte[(int) len];
                readFully(payload, 0, payload.length);
                if (mask != null) {
                    for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
                }
                if (opcode == 0x8) {
                    closeReason = "server-close";
                    break;
                } else if (opcode == 0x9) {
                    synchronized (this) { writeFrame(0xA, payload); }
                } else if (opcode == 0xA) {
                    // pong
                } else if (opcode == 0x1 || opcode == 0x2 || opcode == 0x0) {
                    if (opcode != 0x0) {
                        fragments.reset();
                        fragmentOpcode = opcode;
                    }
                    fragments.write(payload);
                    if (fragments.size() > MAX_FRAME_BYTES) throw new IOException("Mesaj çok büyük.");
                    if (fin && fragmentOpcode == 0x1) {
                        String text = fragments.toString("UTF-8");
                        fragments.reset();
                        fragmentOpcode = -1;
                        if (listener != null && !closed) listener.onMessage(text);
                    }
                }
            }
        } catch (IOException err) {
            if (!closed && listener != null) listener.onError(err.getMessage() == null ? "Bağlantı hatası" : err.getMessage());
        }
        boolean wasClosed = closed;
        closed = true;
        closeQuietly();
        if (!wasClosed && listener != null) listener.onClosed(closeReason);
    }

    private int readByte() throws IOException {
        int b = in.read();
        if (b < 0) throw new EOFException("Bağlantı kapandı.");
        return b;
    }

    private void readFully(byte[] buf, int off, int len) throws IOException {
        int read = 0;
        while (read < len) {
            int n = in.read(buf, off + read, len - read);
            if (n < 0) throw new EOFException("Bağlantı kapandı.");
            read += n;
        }
    }
}
