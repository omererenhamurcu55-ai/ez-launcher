package net.kdt.pojavlaunch;

/**
 * libpojavexec.so (input_bridge_v3.c dvm_testCriticalNative / CriticalNativeTest sınıfı)
 * critical native kullanımını test eder. testCriticalNative(0,0) çağrılırsa critical native'ler kullanılır.
 */
public class CriticalNativeTest {
    public static native void testCriticalNative(int r0, int r1);

    public static void invokeTest() {
        testCriticalNative(0, 0);
    }
}
