package com.example.margin;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.modulith.docs.Documenter;

class ModularityTests {
    ApplicationModules modules = ApplicationModules.of(MarginplatformApplication.class);

    @Test
    void verifiesModuleBoundaries() {
        modules.forEach(m -> System.out.println("module " + m.getIdentifier() + " -> depends on " +
            m.getDirectDependencies(modules).stream().map(d -> d.getTargetModule().getIdentifier().toString()).distinct().sorted().toList()));
        modules.verify();                 // fails on cycles and on access to another module's internals
    }

    @Test
    void writesDocumentation() {
        new Documenter(modules).writeModulesAsPlantUml().writeIndividualModulesAsPlantUml().writeModuleCanvases();
    }
}
