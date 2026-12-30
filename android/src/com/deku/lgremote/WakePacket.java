package com.deku.lgremote;

final class WakePacket {
    static byte[] create(String address) {
        String[] parts = address.split(":");
        if (parts.length != 6) throw new IllegalArgumentException("MAC");
        byte[] packet = new byte[102];
        for (int i = 0; i < 6; i++) {
            packet[i] = (byte) 0xff;
            byte octet = (byte) Integer.parseInt(parts[i], 16);
            for (int offset = 6; offset < packet.length; offset += 6)
                packet[offset + i] = octet;
        }
        return packet;
    }
}
