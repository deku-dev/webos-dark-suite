package com.deku.lgremote;

// Row-major Android rotation matrices, device to world coordinates.
final class WristMotion {
    // World yaw from all three axes stays defined even with the phone upright.
    static float right(float[] a, float[] b, float dt) {
        float sum = 0;
        for (int i = 0; i < 3; i++)
            sum += a[i+3]*b[i] - a[i]*b[i+3];
        return sum / (2*dt);
    }

    // Elevation about the handset's local X axis.
    static float down(float[] a, float[] b, float dt) {
        float sum = 0;
        for (int i = 0; i < 9; i+=3)
            sum += a[i+1]*b[i+2] - a[i+2]*b[i+1];
        return sum / (2*dt);
    }

    static float gain(float speed, float sensitivity) {
        float t = Math.min(1f, Math.max(0f, (speed - 0.10f) / 0.75f));
        float boost = t*t*(3f-2f*t);
        return sensitivity + boost * Math.min(1.8f*sensitivity, 4.5f-sensitivity);
    }
}
