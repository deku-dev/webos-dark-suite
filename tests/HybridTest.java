package com.deku.lgremote;
import static com.deku.lgremote.WristMotionTest.*;
class HybridTest {
    public static void main(String[] args) {
        HybridMotion h = new HybridMotion();
        for(int degrees=-90;degrees<=90;degrees+=5) {
            double neutral=Math.toRadians(degrees);
            float[] a=pose(1, neutral);
            h.center(a);
            for(int direction:new int[]{1,-1}) {
                for(int repeat=0;repeat<10;repeat++){
                    float distance=0;
                    for(int i=0;i<=8;i++){
                        h.update(pose(1,neutral-Math.toRadians(i*direction)),0,0,.01f,1);
                        near(h.dx,0);
                        distance+=h.dy;
                    }
                    near(distance,144*direction);
                    for(int i=8;i>=0;i--){
                        h.update(pose(1,neutral-Math.toRadians(i*direction)),0,0,.01f,1);
                        near(h.dy,0);
                    }
                }
            }
            h.update(pose(1-Math.toRadians(8),neutral),0,0,.01f,1);
            near(h.dx,144);
            near(h.dy,0);
            h.update(a,0,0,.01f,1);
            near(h.dx,0);
        }
        h.reset();
        h.step(0,1.99f,.01f,1);near(h.dy,0);
        h.step(0,12,.01f,1);near(h.dy,336);
        h.step(0,12,.01f,1);near(h.dy,0);
        h.step(0,16,.01f,1);
        h.step(0,16,.01f,1);near(h.dy,8.15f);
        h.step(0,15,.01f,1);near(h.dy,0);
        h.step(0,0,.01f,1);near(h.dy,0);
        h.step(70,0,.01f,1);h.step(17,0,.01f,1);near(h.dx,0);
        h.center(null);h.update(null,1,0,.1f,1);
        if(h.dx<=0) throw new AssertionError("raw");
        // Short travel profile delivered by UI 4.4.2. Keep native defaults tested above.
        h.dead=2; h.fast=4; h.hold=7;
        for(int sign:new int[]{-1,1}) {
            h.reset();
            h.step(0,sign*2,.01f,1);near(h.dy,0);
            h.step(0,sign*4,.01f,1);near(h.dy,sign*48);
            h.step(0,sign*6,.01f,1);near(h.dy,sign*72);
            h.step(0,sign*6,.01f,1);near(h.dy,0);
            h.step(0,sign*7,.01f,1);
            float travel=0;
            for(int i=0;i<150;i++){
                h.step(0,sign*7,.01f,1);
                travel+=sign*h.dy;
            }
            if(Math.abs(travel-1080)>0.01)throw new AssertionError(travel);
            for(int i=6;i>=0;i--){
                h.step(0,sign*i,.01f,1);near(h.dy,0);
            }
        }
        System.out.println("Short travel OK: 7 degrees, both directions");
        System.out.println("Hybrid OK: 740 strokes, cruise, recenter, fallback");
    }
}
