package com.example.margin.reporting;

import com.example.margin.margin.MarginCallIssued;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Service;

@Service
public class RegulatoryReport {
    private final List<Long> reportedCalls = new CopyOnWriteArrayList<>();

    @ApplicationModuleListener
    void on(MarginCallIssued event) { reportedCalls.add(event.callId()); }

    public List<Long> reportedCalls() { return List.copyOf(reportedCalls); }
}
