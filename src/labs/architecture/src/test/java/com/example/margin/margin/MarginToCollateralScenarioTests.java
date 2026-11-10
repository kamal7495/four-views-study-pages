package com.example.margin.margin;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.margin.collateral.CollateralExpectations;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.modulith.test.ApplicationModuleTest.BootstrapMode;
import org.springframework.modulith.test.Scenario;

@ApplicationModuleTest(mode = BootstrapMode.ALL_DEPENDENCIES, extraIncludes = "collateral")   // margin + its dependencies + the listener module
class MarginToCollateralScenarioTests {
    @Autowired MarginService margin;
    @Autowired CollateralExpectations collateral;

    @Test
    void marginCallCreatesCollateralExpectation(Scenario scenario) {
        scenario.stimulate(() -> margin.issueIfDue(812, new BigDecimal("3750000.00")))
            .andWaitForStateChange(() -> collateral.expectedFor(812), v -> v.signum() > 0)
            .andVerify(v -> {
                System.out.println("collateral expected for agreement 812: " + v);
                assertThat(v).isEqualByComparingTo("2750000.00");
            });
    }
}
