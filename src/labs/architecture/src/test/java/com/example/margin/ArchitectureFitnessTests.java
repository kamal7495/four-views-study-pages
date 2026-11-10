package com.example.margin;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noFields;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

/** Fitness functions: architecture rules that run with every build. */
class ArchitectureFitnessTests {
    JavaClasses classes = new ClassFileImporter()
        .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
        .importPackages("com.example.margin");

    @Test
    void moneyIsNeverFloatingPoint() {
        noFields().should().haveRawType(double.class).orShould().haveRawType(float.class)
            .orShould().haveRawType(Double.class).orShould().haveRawType(Float.class)
            .because("binary floating point cannot represent money exactly")
            .check(classes);
    }

    @Test
    void domainModulesDoNotDependOnWebFrameworks() {
        noClasses().that().resideInAnyPackage("..margin.margin..", "..margin.exposure..", "..margin.collateral..")
            .should().dependOnClassesThat().resideInAnyPackage("org.springframework.web..", "jakarta.servlet..")
            .because("domain rules must not depend on how they are exposed")
            .check(classes);
    }
}
