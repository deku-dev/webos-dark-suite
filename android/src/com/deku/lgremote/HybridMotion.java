package com.deku.lgremote;

// Relative yaw and pitch in degrees. A return stroke never undoes a completed move.
final class HybridMotion {
    private final float[] origin = new float[9];
    private final Axis x = new Axis(), y = new Axis();
    private float yaw, pitch, peak;
    private boolean centered, cruising, suspended;
    float dx, dy;
    float dead = 2, fast = 8, hold = 15;

    void reset() {
        centered = cruising = suspended = false;
        yaw = pitch = peak = dx = dy = 0;
        x.last = y.last = 0;
    }

    void center(float[] matrix) {
        reset();
        if (matrix != null) {
            System.arraycopy(matrix, 0, origin, 0, 9);
            centered = Math.hypot(origin[0], origin[3]) > 0.25;
        }
    }

    void update(float[] m, float vx, float vy, float dt, float sensitivity) {
        if (centered && m != null) {
            // The right edge is unchanged by pitch. Undo world yaw before
            // comparing the new top edge to the neutral top and screen normal.
            double a = Math.atan2(origin[3]*m[0]-origin[0]*m[3],
                                  origin[0]*m[0]+origin[3]*m[3]);
            double c = Math.cos(a), s = Math.sin(a);
            double u = c*m[1]-s*m[4], v = s*m[1]+c*m[4];
            yaw = (float)Math.toDegrees(a);
            pitch = (float)Math.toDegrees(Math.atan2(
                -(origin[2]*u+origin[5]*v+origin[8]*m[7]),
                  origin[1]*u+origin[4]*v+origin[7]*m[7]));
        } else {
            if (Math.abs(vx) > 0.02f) yaw += Math.toDegrees(vx*dt);
            if (Math.abs(vy) > 0.02f) pitch += Math.toDegrees(vy*dt);
        }
        step(yaw, pitch, dt, sensitivity);
    }

    void step(float right, float down, float dt, float sensitivity) {
        float radius = (float)Math.hypot(right, down);
        if (radius > 55) suspended = true;
        if (suspended) {
            if (radius <= dead) {
                suspended = cruising = false;
                peak = x.last = y.last = 0;
            }
            // Repositioning the phone should not send the cursor across the TV.
            dx = dy = 0;
            return;
        }
        dx = x.stroke(right)*sensitivity;
        dy = y.stroke(down)*sensitivity;
        if (radius < hold - 1) {
            cruising = false;
            peak = 0;
        } else if (radius >= hold && peak == 0) {
            cruising = true;
        }
        if (cruising) {
            peak = Math.max(peak, radius);
            if (radius < peak - 0.6f) cruising = false;
            else {
                float speed = Math.min(1500, 720 + 95*Math.max(0, radius-hold));
                float move = speed * Math.min(sensitivity, 1.8f) * dt / radius;
                dx += right*move;
                dy += down*move;
            }
        }
    }

    private final class Axis {
        float last;
        float stroke(float angle) {
            float a = Math.min(hold, Math.abs(angle));
            if (a <= dead) { last = 0; return 0; }
            if (last*angle < 0) last = 0;
            float old = Math.abs(last);
            if (a <= old) {
                if (a < old-0.6f) last = Math.copySign(a+0.6f, angle);
                return 0;
            }
            last = Math.copySign(a, angle);
            return Math.copySign(distance(a)-distance(old), angle);
        }
        float distance(float a) {
            float extra = Math.max(0, a-fast);
            return 24*Math.max(0, a-dead) + 6*extra*extra;
        }
    }
}
