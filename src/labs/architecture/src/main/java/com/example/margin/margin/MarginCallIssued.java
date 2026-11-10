package com.example.margin.margin;

import java.math.BigDecimal;

/** Domain event published by the margin module; other modules react to it. */
public record MarginCallIssued(long callId, long agreementId, BigDecimal amount) { }
