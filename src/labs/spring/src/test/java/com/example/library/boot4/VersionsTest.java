package com.example.library.boot4;

import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringBootVersion;
import org.springframework.core.SpringVersion;

class VersionsTest {
    @Test
    void printVersions() throws Exception {
        System.out.println("VERSIONS Spring Boot " + SpringBootVersion.getVersion() + " | Spring Framework " + SpringVersion.getVersion());
        System.out.println("VERSIONS Hibernate " + org.hibernate.Version.getVersionString());
        System.out.println("VERSIONS Tomcat " + org.apache.catalina.util.ServerInfo.getServerNumber());
        for (String c : new String[]{"tools.jackson.databind.ObjectMapper", "com.fasterxml.jackson.databind.ObjectMapper"}) {
            try { Class.forName(c); System.out.println("VERSIONS class present: " + c); } catch (ClassNotFoundException e) { System.out.println("VERSIONS class absent:  " + c); }
        }
        System.out.println("VERSIONS Jakarta Servlet " + jakarta.servlet.ServletContext.class.getPackage().getSpecificationVersion() + " | Jakarta Persistence " + jakarta.persistence.Persistence.class.getPackage().getSpecificationVersion() + " | Jakarta Validation " + jakarta.validation.Validation.class.getPackage().getSpecificationVersion());
        System.out.println("VERSIONS java.version " + System.getProperty("java.version"));
    }
}
