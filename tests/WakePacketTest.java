package com.deku.lgremote;
public class WakePacketTest {
    public static void main(String[] args) {
        for (String address:args) {
            byte[] b=WakePacket.create(address);
            if(b.length!=102)throw new AssertionError();
            for(int i=0;i<6;i++)if(b[i]!=(byte)255)throw new AssertionError();
            for(int i=6;i<102;i++)
                if((b[i]&255)!=Integer.parseInt(address.split(":")[i%6],16))throw new AssertionError();
        }
        System.out.println("Wake packets OK: "+args.length);
    }
}