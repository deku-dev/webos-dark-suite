package com.deku.lgremote;
class WristMotionTest {
    static float[] pose(double yaw, double pitch) {
        float c=(float)Math.cos(yaw), s=(float)Math.sin(yaw);
        float a=(float)Math.cos(pitch), b=(float)Math.sin(pitch);
        return new float[]{c,-s*a,s*b,s,c*a,-c*b,0,b,a};
    }
    static void near(float a,float b) {
        if(Math.abs(a-b)>0.001f)throw new AssertionError(a+" vs "+b);
    }
    public static void main(String[] args) {
        for(int deg=-90;deg<=90;deg+=5){
            double angle=Math.toRadians(deg);
            float[] start=pose(1,angle), right=pose(.99,angle), down=pose(1,angle-.01);
            near(WristMotion.right(start,right,.01f),1);
            near(WristMotion.down(start,right,.01f),0);
            near(WristMotion.down(start,down,.01f),1);
            near(WristMotion.right(start,down,.01f),0);
        }
        near(WristMotion.gain(.05f,1),1);
        near(WristMotion.gain(1,1),2.8f);
        near(WristMotion.gain(1,3.5f),4.5f);
        System.out.println("37 orientations and gain OK");
    }
}
