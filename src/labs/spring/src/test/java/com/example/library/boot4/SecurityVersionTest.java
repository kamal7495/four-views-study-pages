package com.example.library.boot4;

import org.junit.jupiter.api.Test;

class SecurityVersionTest {
    @Test
    void printSecurityVersion() {
        System.out.println("SECURITY Spring Security core " + org.springframework.security.core.SpringSecurityCoreVersion.getVersion());
        try { Class<?> c = Class.forName("org.springframework.boot.http.client.InetAddressFilter"); System.out.println("SECURITY InetAddressFilter class present: " + c.getName()); }
        catch (ClassNotFoundException e) { System.out.println("SECURITY InetAddressFilter not found in org.springframework.boot.http.client"); }
    }
}
