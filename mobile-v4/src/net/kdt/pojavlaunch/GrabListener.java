package net.kdt.pojavlaunch;

/**
 * Pojav'ın GrabListener arayüzü uyum shim'i (CallbackBridge grab eventleri için).
 */
public interface GrabListener {
    void onGrabState(boolean grabbing);
}
