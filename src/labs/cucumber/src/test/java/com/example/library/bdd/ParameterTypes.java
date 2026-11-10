package com.example.library.bdd;

import io.cucumber.java.ParameterType;
import java.time.LocalDate;

public class ParameterTypes {
    @ParameterType("\\d{4}-\\d{2}-\\d{2}")
    public LocalDate localDate(String text) { return LocalDate.parse(text); }
}
