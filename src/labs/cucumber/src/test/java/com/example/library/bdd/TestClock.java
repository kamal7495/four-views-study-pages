package com.example.library.bdd;

import java.time.*;

/** A clock the scenarios can set, so "today" is the same on every run. */
public class TestClock extends Clock {
    private Instant now = Instant.now();
    private final ZoneId zone = ZoneId.of("UTC");

    public void setToday(LocalDate day) { now = day.atStartOfDay(zone).toInstant(); }
    @Override public ZoneId getZone() { return zone; }
    @Override public Clock withZone(ZoneId z) { return this; }
    @Override public Instant instant() { return now; }
}
