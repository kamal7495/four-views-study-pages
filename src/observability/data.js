/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'pillars',short:'Three pillars',title:`The three pillars and signal correlation`,
 body:[
  `Monitoring answers "is the system healthy?" using known thresholds; observability answers "why is this unfamiliar failure happening right now?" from telemetry emitted by the system. The three classic signals play distinct roles: [[metrics]] are cheap numeric aggregates over time that detect symptoms fast, [[traces]] follow one request's causal tree across services to pinpoint where time or errors occurred, and [[logs]] record rich discrete events for deep forensic detail inside a single component.`,
  `Three separate dashboards do not make a system observable. Power comes from explicit correlation: every structured log carries the active [[trace_id]] and [[span_id]], metrics attach trace [[exemplars]] on histogram buckets, and all three signals share consistent resource attributes like [[service.name]], [[deployment.environment]], and [[k8s.pod.name]]. That shared vocabulary turns a 30-minute grep hunt into a two-click pivot from an alert to the exact failing span and its logs.`],
 analogy:`Metrics are a hospital heart-rate monitor that rings the alarm, traces are the X-ray showing which artery is blocked, and logs are the detailed surgical chart—all stapled to the same patient wristband (trace_id).`,
 codes:[
  {file:'Instead of: three isolated silos stitched together by timestamps',lang:'log',code:`Metric alert: checkout_p99 = 2.4s at 15:04 UTC
Logs grep:    "15:04:05 ERROR payment failed"   # which of 25,000 req/s is this?
Trace UI:     manually filter by service=checkout, duration > 2s, hope it matches`},
  {file:'Try: correlated signals linked by trace_id and exemplars',lang:'log',code:`Metric spike: http_server_duration_seconds_bucket{route="/v1/checkout",le="2.5"}
  -> exemplar: trace_id=4bf92f3577b34da6a3ce929d0e0e4736 (2.104s)
  -> trace view: span 7b21c4e98a10f302 (payments: 504 Timeout, 2104ms)
  -> logs{trace_id="4bf92f3577b34da6a3ce929d0e0e4736"}: exact error + retry context`}],
 say:`Metrics tell you what broke, traces tell you where across services, and logs tell you why; correlating them via trace_id, span_id, and exemplars makes incident triage fast.`},

{id:'structured-logs',short:'Structured logs',title:`Structured JSON logging, log levels and PII scrubbing`,
 body:[
  `Unstructured printf strings break the moment someone adds a comma or newline, forcing fragile regex parsers at query time. Emit one [[JSON]] object per event with stable keys ([[ts]], [[level]], [[msg]], [[service]], [[trace_id]], [[route]], [[duration_ms]])—often consolidated into a single canonical wide event per request rather than twenty chatty lines. Use log levels intentionally: [[ERROR]] for actionable failures, [[WARN]] for degraded fallbacks, [[INFO]] for lifecycle and request summaries, and [[DEBUG]] off in production unless dynamically scoped.`,
  `Logs are a primary leak vector for sensitive data. Never dump raw request headers, payloads, or user objects into logs; instead, build an allow-list of safe fields and run a redaction filter at both the application logger and the Collector to mask emails, tokens, card numbers, and [[Authorization]] headers before serialization. Scrubbing at the source guarantees secrets never hit disk or third-party log archives.`],
 analogy:`Like shipping cargo with a standard customs manifest (fixed fields, redacted personal data) instead of stuffing handwritten sticky notes inside every box.`,
 codes:[
  {file:'Instead of: unstructured text leaking PII',lang:'py',code:`logger.info(f"Checkout failed for {user.email} token={req.headers['Authorization']} err={err}")
# Fragile to parse, leaks email and bearer token into permanent log storage`},
  {file:'Try: structured JSON with allow-listed fields and scrubbing',lang:'py',code:`logger.error("checkout_failed", extra={
    "order_id": order.id, "route": "/v1/checkout", "status": 504,
    "trace_id": current_trace_id(), "user_email": redact(user.email),
})  # Emits valid JSON with "[REDACTED]" and queryable typed keys`}],
 say:`I emit structured JSON logs with consistent keys and strict log levels, using allow-listed fields plus layered scrubbing so PII and secrets never enter log storage.`},

{id:'metric-types',short:'Metric types',title:`Counter, Gauge, Histogram and Summary`,
 body:[
  `Prometheus and OpenTelemetry define four foundational metric instruments. A [[Counter]] is monotonically increasing (requests, errors, bytes) and queried with [[rate()]] or [[increase()]] because restarts reset it to zero. A [[Gauge]] moves up and down to represent current state (in-flight requests, queue depth, memory in use). Choosing the wrong instrument—like putting request latency in a Gauge—hides spikes between scrapes.`,
  `For latency distributions, choose [[Histogram]] over [[Summary]] whenever you run more than one replica. A [[Summary]] computes quantiles (p50, p95, p99) locally inside each pod; you cannot mathematically average or sum percentiles across pods. A [[Histogram]] counts observations into cumulative [[_bucket]] counters (plus [[_sum]] and [[_count]]), which are additive across pods, zones, and routes—so [[histogram_quantile(0.99, sum by (le) (rate(...)))]] yields a valid fleet-wide p99. Native (exponential) histograms improve accuracy without hand-tuned bucket boundaries.`],
 analogy:`Averaging each store's median wait time tells you nothing about the chain's true median; pooling everyone's wait times into shared time buckets (a histogram) lets you compute the real fleet percentile.`,
 codes:[
  {file:'Instead of: averaging pre-calculated Summary quantiles across pods',lang:'log',code:`# Mathematically invalid when pods handle uneven traffic!
avg(http_request_duration_seconds{quantile="0.99", service="checkout"})`},
  {file:'Try: summing Histogram buckets first, then computing fleet p99',lang:'log',code:`histogram_quantile(
  0.99,
  sum by (le) (rate(http_server_duration_seconds_bucket{service="checkout"}[5m]))
)`}],
 say:`Counters measure rates, Gauges measure point-in-time state, and Histograms—unlike Summaries—produce additive buckets so you can accurately compute fleet-wide p99 across pods.`},

{id:'red-use',short:'RED & USE',title:`RED for services, USE for resources`,
 body:[
  `Facing a blank dashboard, two complementary frameworks tell you what to measure first. The [[RED]] method models request-driven services from the caller's perspective: [[Rate]] (requests per second), [[Errors]] (failed requests per second or ratio), and [[Duration]] (latency distribution, typically p50/p95/p99 via Histograms). RED dashboards reveal immediately whether a microservice is hurting its callers.`,
  `The [[USE]] method models underlying infrastructure resources—CPUs, memory, disk I/O, network links, thread pools, and DB connection pools: [[Utilization]] (percent busy), [[Saturation]] (queue length or throttled work waiting for the resource), and [[Errors]] (hardware/driver/timeout errors). Saturation is often the earliest warning: a Kubernetes pod at 55% average CPU can still suffer 600 ms latency spikes if [[CFS CPU throttling]] is starving bursts.`],
 analogy:`RED is the restaurant dining room (orders per minute, wrong dishes, wait time); USE is the kitchen hardware (oven capacity used, tickets backed up on the rail, broken burners).`,
 codes:[
  {file:'Instead of: staring at CPU % alone during a latency outage',lang:'log',code:`# CPU utilization looks fine (58%), but checkout p99 is 650 ms
avg(rate(container_cpu_usage_seconds_total{app="checkout"}[5m]))  # -> 0.58`},
  {file:'Try: pairing RED service symptoms with USE saturation signals',lang:'log',code:`# RED: p99 duration and 5xx error ratio
histogram_quantile(0.99, sum by (le) (rate(http_server_duration_seconds_bucket[5m])))
# USE: container CPU throttling ratio & DB pool wait queue
rate(container_cpu_cfs_throttled_periods_total[5m]) / rate(container_cpu_cfs_periods_total[5m])`}],
 say:`I use RED (Rate, Errors, Duration) to watch every request-driven service and USE (Utilization, Saturation, Errors) to diagnose resource bottlenecks underneath.`},

{id:'cardinality',short:'Cardinality',title:`Preventing high-cardinality label explosions`,
 body:[
  `Every unique combination of metric name and label key-value pairs creates a distinct time series in a TSDB like Prometheus. Adding a label with bounded values (like 5 HTTP status classes or 12 parameterized routes) multiplies series cleanly; adding an unbounded identifier—[[user_id]], [[order_id]], [[trace_id]], client IP, or a raw URL path like [[/v1/orders/98412]]—multiplies series by millions, exhausting TSDB memory, ballooning index lookups, and causing OOM crashes.`,
  `Keep metric labels strictly bounded: normalize paths to route templates ([[/v1/orders/{id}]]), group status codes or keep standard HTTP codes only, and avoid dynamic error messages as labels. Put high-cardinality dimensions where they belong: structured logs, trace span attributes, and metric [[exemplars]]. Enforce label allow-lists or drop rules in the OpenTelemetry Collector or Prometheus [[metric_relabel_configs]] as a guardrail.`],
 analogy:`A filing cabinet with folders for each department works for years; creating a separate hanging folder for every individual customer receipt collapses the floor.`,
 codes:[
  {file:'Instead of: raw URL paths and user IDs as metric labels',lang:'py',code:`# 1M users x 50k paths = instant Prometheus OOMKill
HTTP_REQS.labels(path=request.url.path, user_id=user.id, status=res.status).inc()`},
  {file:'Try: bounded route templates in metrics, high-cardinality IDs in spans',lang:'py',code:`HTTP_REQS.labels(route="/v1/orders/{id}", status=str(res.status)).inc()
span.set_attribute("enduser.id", user.id)
span.set_attribute("app.order_id", order.id)`}],
 say:`Time-series cardinality grows as the Cartesian product of label values, so I keep metric labels strictly bounded to route templates and status codes and put user or order IDs on traces and logs.`},

{id:'distributed-tracing',short:'Tracing & spans',title:`Distributed tracing with OpenTelemetry`,
 body:[
  `A [[trace]] represents the end-to-end journey of one logical request across a distributed system as a directed tree of [[spans]]. Each span records an operation name, start and end timestamps, a shared [[trace_id]], its own [[span_id]], its [[parent_span_id]], a [[SpanKind]] (SERVER, CLIENT, PRODUCER, CONSUMER, INTERNAL), key-value [[attributes]], timestamped [[events]] (such as exceptions or retries), and a [[status]] (UNSET, OK, ERROR).`,
  `OpenTelemetry provides vendor-neutral APIs and SDKs so instrumentation code is written once and exported via [[OTLP]]. Let auto-instrumentation cover standard HTTP, gRPC, and database clients, then add manual spans only around high-value business boundaries—avoid creating tiny spans inside tight loops, which inflate overhead and clutter flame graphs. Always call [[span.record_exception(err)]] and set [[StatusCode.ERROR]] on failures so tail samplers and trace UIs highlight the broken hop.`],
 analogy:`A trace is a multi-leg flight itinerary: one booking reference (trace_id) links every flight segment and layover (spans), showing exactly which leg caused the missed connection.`,
 codes:[
  {file:'Instead of: manual timing prints that lose parent-child causality',lang:'py',code:`t0 = time.monotonic()
charge_card(order)
print(f"charge_card took {(time.monotonic() - t0) * 1000:.1f}ms")  # isolated from caller`},
  {file:'Try: OpenTelemetry child span with structured attributes and error status',lang:'py',code:`with tracer.start_as_current_span("payments.charge", kind=SpanKind.CLIENT) as span:
    span.set_attribute("app.order_id", order.id)
    try:
        return charge_card(order)
    except Exception as exc:
        span.record_exception(exc)
        span.set_status(Status(StatusCode.ERROR, str(exc)))
        raise`}],
 say:`OpenTelemetry traces model each request as a tree of spans carrying attributes, events, and error status, exported over OTLP without vendor lock-in.`},

{id:'context-propagation',short:'W3C traceparent',title:`W3C traceparent propagation across HTTP and queues`,
 body:[
  `Distributed traces only connect across process boundaries if every hop forwards trace context. The [[W3C Trace Context]] standard defines two headers: [[traceparent]] (formatted as [[version-trace_id-parent_id-trace_flags]], e.g. [[00-4bf9...4736-00f0...02b7-01]]) and [[tracestate]] for vendor-specific metadata. When Service A calls Service B, A injects its current context into outbound headers and B extracts it to make A's span the parent of B's server span.`,
  `HTTP middleware usually handles propagation automatically, but [[asynchronous boundaries]]—Kafka topics, SQS queues, background thread pools, and scheduled jobs—are where traces break most often. Producers must explicitly [[inject()]] context into message headers, and consumers must [[extract()]] it before starting their span (using [[Span Links]] when a single batch consumer processes messages from multiple upstream traces).`],
 analogy:`Like passing a baton stamped with the team's race number at every relay handoff—including when the baton sits in a locker (a queue) until the next runner arrives.`,
 codes:[
  {file:'Instead of: publishing a queue message without trace headers',lang:'py',code:`producer.send("orders.created", value=payload)
# Consumer starts a brand-new root trace; causality with checkout is lost`},
  {file:'Try: injecting W3C traceparent into message headers and extracting on consume',lang:'py',code:`headers = {}
propagate.inject(headers)                         # adds traceparent & tracestate
producer.send("orders.created", value=payload, headers=list(headers.items()))
# Consumer: ctx = propagate.extract(dict(msg.headers))
# with tracer.start_as_current_span("orders.consume", context=ctx): ...`}],
 say:`W3C traceparent keeps trace_id intact and links parent_span_id across HTTP, gRPC, and async queues when producers inject and consumers extract context explicitly.`},

{id:'sampling',short:'Sampling',title:`Head-based vs tail-based sampling`,
 body:[
  `Tracing 100% of requests at tens of thousands of RPS is prohibitively expensive and mostly stores identical fast 200 OKs. [[Head-based sampling]] decides at the entry point—before the request runs—whether to keep the trace (e.g., 1% deterministic hash of [[trace_id]], propagated via [[trace-flags]]). Head sampling is cheap and stateless, but because it decides blindly up front, it drops 99% of rare errors and unexpected p99 latency spikes.`,
  `[[Tail-based sampling]] buffers spans in the OpenTelemetry Collector until a trace completes (after a decision wait window), then evaluates policies over the entire trace: keep 100% of traces with an [[ERROR]] span, keep 100% of traces exceeding a latency threshold (e.g. > 500 ms), and keep 1–5% of normal traces for baseline comparison. Tail sampling requires extra Collector memory and [[traceID]]-based routing so every span of a trace lands on the same sampler instance.`],
 analogy:`Head sampling is tossing 99% of security camera tapes before anything happens; tail sampling keeps a short rolling buffer and permanently saves every tape where an alarm tripped.`,
 codes:[
  {file:'Instead of: naive 1% head sampling that blinds error debugging',lang:'yaml',code:`# SDK config: drops 99% of 500 errors and timeouts before they even occur
OTEL_TRACES_SAMPLER: parentbased_traceidratio
OTEL_TRACES_SAMPLER_ARG: "0.01"`},
  {file:'Try: tail-based sampling policies in the OTel Collector',lang:'yaml',code:`processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - { name: keep-errors, type: status_code, status_codes: [ERROR] }
      - { name: keep-slow,   type: latency,     threshold_ms: 500 }
      - { name: baseline,    type: probabilistic, sampling_percentage: 2 }`}],
 say:`Head sampling is stateless and cheap but misses rare failures; tail-based sampling buffers finished traces in a traceID-routed Collector tier to keep 100% of errors and slow outliers.`},

{id:'otel-collector',short:'OTel Collector',title:`OpenTelemetry Collector pipelines and resilience`,
 body:[
  `The [[OpenTelemetry Collector]] decouples application code from observability backends. Services ship traces, metrics, and logs over [[OTLP]] to Collector pipelines composed of [[receivers]] (ingest), [[processors]] (transform, redact, filter, sample, batch), and [[exporters]] (send to Prometheus, Tempo, Jaeger, Loki, or commercial SaaS). Changing vendors or adding PII redaction becomes a Collector config update instead of redeploying 40 microservices.`,
  `Processor ordering directly determines Collector stability. Always place [[memory_limiter]] first so it applies backpressure before the Collector OOMKills during traffic spikes, followed by scrubbing/enrichment processors ([[transform]], [[attributes]], [[tail_sampling]]), and put [[batch]] last to compress outbound network traffic. For tail sampling at scale, deploy a two-tier topology: a stateless gateway tier running the [[loadbalancing]] exporter ([[routing_key: traceID]]) feeding a stateful tail-sampling tier.`],
 analogy:`Like a municipal mail sorting hub: check weight limits at the loading dock first (memory_limiter), redact restricted labels, group related envelopes together, and pack them into bulk crates (batch) for delivery.`,
 codes:[
  {file:'Instead of: batching before memory limits and shipping directly from apps',lang:'yaml',code:`service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [batch, memory_limiter]   # bug: batch queues unbounded RAM first
      exporters: [otlp/vendor]`} ,
  {file:'Try: memory_limiter first, redaction in the middle, batch last',lang:'yaml',code:`service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, transform/redact_pii, tail_sampling, batch]
      exporters: [otlp/traces_backend]`}],
 say:`The OTel Collector keeps apps vendor-neutral and enforces memory_limiter first, centralized PII scrubbing and sampling in the middle, and batching last.`},

{id:'exemplars',short:'Exemplars',title:`Exemplars: jumping from metrics straight to traces`,
 body:[
  `Metrics are great at spotting a p99 latency jump on a dashboard, while traces explain why—but historically, bridging the two meant guessing timestamps and hunting through trace search filters. [[Exemplars]] close that gap: when a service records a histogram observation (such as a 2.1 s checkout request) inside a sampled span, the SDK attaches a tiny metadata tuple—typically [[{trace_id="..."}]] plus the observed value and timestamp—to that histogram bucket.`,
  `Because Prometheus stores exemplars in a fixed-size circular ring buffer rather than creating new time series, exemplars add zero cardinality risk. In Grafana or similar UIs, exemplars appear as clickable dots overlaid directly on your RED latency graph; clicking a dot at the top of a spike opens the exact distributed trace responsible for that outlier.`],
 analogy:`Like footnotes on a financial chart: the graph stays clean and aggregated, while clicking a single outlier spike opens the exact invoice that caused it.`,
 codes:[
  {file:'Instead of: putting trace_id as a metric label to link charts to traces',lang:'log',code:`# Catastrophic: creates one permanent time series per HTTP request
http_server_duration_seconds_bucket{route="/v1/checkout",trace_id="4bf9...",le="2.5"} 1`},
  {file:'Try: OpenMetrics exemplar attached out-of-band to the bucket',lang:'log',code:`# Zero extra time series; ring buffer stores the sample trace_id link
http_server_duration_seconds_bucket{route="/v1/checkout",le="2.5"} 42 # {trace_id="4bf92f3577b34da6a3ce929d0e0e4736"} 2.104 1766415845`}],
 say:`Exemplars attach a sample trace_id to histogram buckets out-of-band, letting engineers jump from a metric spike straight into a trace with zero cardinality explosion.`},

{id:'sli-slo',short:'SLIs & SLOs',title:`SLIs, SLOs, Error Budgets and burn-rate alerting`,
 body:[
  `An [[SLI]] (Service Level Indicator) is a carefully defined ratio measuring user happiness—typically good events divided by valid events (e.g., non-5xx checkout requests under 300 ms). An [[SLO]] (Service Level Objective) sets the target over a rolling window (e.g., 99.9% over 30 days), which automatically defines an [[Error Budget]] (100% − 99.9% = 0.1%, or ~43.2 minutes of total downtime per month) that balances feature velocity against reliability.`,
  `Alerting directly on raw error rates causes false pages on short blips or misses slow leaks. Instead, alert on [[burn rate]]—how fast you consume the error budget relative to a steady 30-day pace (burn rate 1x exhausts the budget in 30 days; 14.4x exhausts 2% of the budget in 1 hour). Use [[multi-window multi-burn-rate]] rules (e.g., page when burn rate exceeds 14.4x over both 1h and 5m windows, or 6x over 6h and 30m; open a ticket at 3x over 1d and 2h). Requiring the short confirmation window ensures alerts clear quickly once an outage is mitigated.`],
 analogy:`An error budget is a monthly fuel tank; burn-rate alerting wakes you up if you are draining 2% of the month's fuel per hour, not when you tap the accelerator for three seconds.`,
 codes:[
  {file:'Instead of: brittle static threshold over a single short window',lang:'yaml',code:`- alert: HighErrorRate
  expr: sum(rate(http_requests_total{status=~"5.."}[1m])) / sum(rate(http_requests_total[1m])) > 0.001
  # Pages on every 10-second blip; misses slow budget drain if raised to 2%`},
  {file:'Try: multi-window fast-burn SLO alert (99.9% SLO -> 0.001 budget)',lang:'yaml',code:`- alert: CheckoutSLOFastBurn
  expr: |
    (sli:checkout_error_ratio:rate1h > (14.4 * 0.001))
    and
    (sli:checkout_error_ratio:rate5m > (14.4 * 0.001))
  labels: { severity: page }`}],
 say:`I express reliability as good/valid SLIs with an SLO error budget, and page using multi-window multi-burn-rate alerts so pages are fast, precise, and reset cleanly after mitigation.`},

{id:'alert-fatigue',short:'Alert hygiene',title:`Preventing alert fatigue: symptom paging and actionability`,
 body:[
  `Every unnecessary page degrades incident response: when on-call engineers receive dozens of self-healing "CPU > 80%" or "single pod restarted" pages, they normalize ignoring alerts and miss real outages. Apply a strict bar to every paging alert: it must signal real or imminent user-facing impact (a [[symptom]], such as SLO burn rate or imminent disk/pool exhaustion), require immediate human action, and link directly to a verified [[runbook]] and correlated dashboard.`,
  `Keep [[cause]] signals—high CPU, garbage collection pauses, elevated retry counts, single pod OOMs—on diagnostic dashboards or low-urgency tickets where they help you investigate once a symptom alert fires. Curb flapping with appropriate evaluation windows ([[for:]] clauses or multi-window burn rates), group related alerts by service via [[Alertmanager]] inhibition/grouping rules, and audit alert precision weekly to delete or tune noisy rules.`],
 analogy:`A smoke detector should ring when there is actual smoke (symptom), not every time the oven preheats to 200 °C (cause).`,
 codes:[
  {file:'Instead of: cause-based paging with no runbook or grouping',lang:'yaml',code:`- alert: HighPodCPU
  expr: rate(container_cpu_usage_seconds_total[1m]) > 0.80
  labels: { severity: page }   # wakes on-call during normal autoscaling bursts`},
  {file:'Try: actionable symptom alert with runbook and Alertmanager grouping',lang:'yaml',code:`- alert: CheckoutErrorBudgetFastBurn
  expr: sli:checkout_error_ratio:rate1h > 0.0144 and sli:checkout_error_ratio:rate5m > 0.0144
  labels: { severity: page, service: checkout }
  annotations:
    summary: "Checkout burning 30d error budget at >14.4x"
    runbook_url: "https://runbooks.internal/checkout-slo-burn"`}],
 say:`I page strictly on actionable user-facing symptoms and imminent saturation with linked runbooks, demote cause metrics like CPU to dashboards, and audit alert noise continuously.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Emit structured JSON logs with level filtering and PII scrubbing`,
 what:`Build a reusable JSON log formatter that outputs stable typed fields, respects LOG_LEVEL, and scrubs emails and Authorization bearer tokens before serialization. Predict how many lines emit and what happens to the email and token.`,
 files:[{name:`logging_setup.py`,lang:`py`,code:`import json, logging, os, re, time

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}")
SECRET_KEYS = {"authorization", "token", "password", "card_number"}

def scrub_value(key, val):
    if key.lower() in SECRET_KEYS:
        return "[REDACTED]"
    if isinstance(val, str):
        return EMAIL_RE.sub("[REDACTED]", val)
    return val

class JsonScrubbingFormatter(logging.Formatter):
    def format(self, record):
        payload = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created)),
            "level": record.levelname,
            "service": "checkout-api",
            "msg": scrub_value("msg", record.getMessage()),
        }
        for k, v in getattr(record, "fields", {}).items():
            payload[k] = scrub_value(k, v)
        return json.dumps(payload, separators=(",", ":"))`},
  {name:`demo_logs.py`,lang:`py`,code:`import logging, os
from logging_setup import JsonScrubbingFormatter

handler = logging.StreamHandler()
handler.setFormatter(JsonScrubbingFormatter())
log = logging.getLogger("checkout")
log.setLevel(os.getenv("LOG_LEVEL", "INFO"))
log.addHandler(handler)

log.debug("cache_lookup", extra={"fields": {"key": "sku:42"}})
log.info("checkout_started", extra={"fields": {
    "order_id": "ord_8841",
    "customer": "alice@example.com",
    "authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.secret",
    "amount_cents": 4900,
}})`}],
 hood:`Setting LOG_LEVEL=INFO drops the verbose DEBUG line before formatting runs, avoiding serialization overhead on the hot path. For the INFO event, the formatter scans both secret key names and email patterns so sensitive values become "[REDACTED]" while keeping clean, machine-parseable JSON.`,
 run:{cmd:`$ LOG_LEVEL=INFO python demo_logs.py
{"ts":"2026-12-22T15:04:05Z","level":"INFO","service":"checkout-api","msg":"checkout_started","order_id":"ord_8841","customer":"[REDACTED]","authorization":"[REDACTED]","amount_cents":4900}`}},

{title:`Instrument a service with OpenTelemetry spans, attributes and error events`,
 what:`Configure an OpenTelemetry TracerProvider with service resource attributes, wrap a checkout flow in a parent span with two child spans (inventory check and payment charge), and record an exception when Payments times out. Predict how many spans appear and where ERROR status is set.`,
 files:[{name:`tracing_demo.py`,lang:`py`,code:`from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor, ConsoleSpanExporter
from opentelemetry.trace import SpanKind, Status, StatusCode

resource = Resource.create({"service.name": "checkout-api", "deployment.environment": "prod"})
provider = TracerProvider(resource=resource)
provider.add_span_processor(SimpleSpanProcessor(ConsoleSpanExporter()))
trace.set_tracer_provider(provider)
tracer = trace.get_tracer("checkout.service")

def process_checkout(order_id):
    with tracer.start_as_current_span("POST /v1/checkout", kind=SpanKind.SERVER) as root:
        root.set_attribute("app.order_id", order_id)
        with tracer.start_as_current_span("inventory.reserve", kind=SpanKind.CLIENT) as inv:
            inv.set_attribute("app.sku_count", 2)
        with tracer.start_as_current_span("payments.charge", kind=SpanKind.CLIENT) as pay:
            try:
                raise TimeoutError("card-network read timeout after 420ms")
            except TimeoutError as exc:
                pay.record_exception(exc)
                pay.set_status(Status(StatusCode.ERROR, "payment_timeout"))
                root.set_status(Status(StatusCode.ERROR, "downstream_timeout"))
                raise`}],
 hood:`All three spans share the exact same 16-byte trace_id while inventory.reserve and payments.charge point their parent_span_id to the POST /v1/checkout root span. Calling record_exception attaches a structured span event with exception.type and stack trace, and StatusCode.ERROR signals tail samplers and trace UIs that this request failed.`,
 run:{cmd:`$ python tracing_demo.py
span=inventory.reserve trace_id=4bf92f3577b34da6a3ce929d0e0e4736 parent=00f067aa0ba902b7 status=UNSET  dur=28ms
span=payments.charge   trace_id=4bf92f3577b34da6a3ce929d0e0e4736 parent=00f067aa0ba902b7 status=ERROR  dur=420ms event=exception(TimeoutError)
span=POST /v1/checkout trace_id=4bf92f3577b34da6a3ce929d0e0e4736 parent=None             status=ERROR  dur=452ms`}},

{title:`Propagate W3C traceparent across HTTP and an async message queue`,
 what:`Extract an incoming W3C traceparent header at checkout, inject the child span context into a Kafka message's headers, and extract it on the fulfillment consumer 90 ms later. Predict which identifier remains identical across all three hops and which changes.`,
 files:[{name:`propagate_demo.py`,lang:`py`,code:`from opentelemetry import propagate, trace
from opentelemetry.trace import SpanKind

tracer = trace.get_tracer("checkout.propagation")
incoming_http = {
    "traceparent": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    "tracestate": "vendor=edge-us-east",
}

def handle_http_and_publish(http_headers):
    parent_ctx = propagate.extract(http_headers)
    with tracer.start_as_current_span("checkout.publish_order", context=parent_ctx, kind=SpanKind.PRODUCER):
        kafka_headers = {}
        propagate.inject(kafka_headers)
        return kafka_headers

def consume_kafka_event(kafka_headers):
    msg_ctx = propagate.extract(kafka_headers)
    with tracer.start_as_current_span("fulfillment.reserve", context=msg_ctx, kind=SpanKind.CONSUMER) as span:
        sc = span.get_span_context()
        print(f"consumer trace_id={sc.trace_id:032x} span_id={sc.span_id:016x}")` }],
 hood:`W3C Trace Context encodes version, trace_id, parent_id, and trace-flags in one hyphenated header. Extracting on ingress preserves trace_id (4bf9...4736), and injecting into Kafka headers bridges the async queue boundary so the consumer creates a new child span_id under checkout's producer span instead of starting a disconnected root trace.`,
 run:{cmd:`$ python propagate_demo.py
http_in     traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
kafka_out   traceparent=00-4bf92f3577b34da6a3ce929d0e0e4736-7b21c4e98a10f302-01
consumer    trace_id=4bf92f3577b34da6a3ce929d0e0e4736 span_id=9c30a1e4d5f218b0 parent_span_id=7b21c4e98a10f302 (+90ms)`}},

{title:`Inject trace_id and span_id into structured JSON logs`,
 what:`Extend the JSON log formatter to pull trace_id and span_id automatically from OpenTelemetry's active span context, and compare an in-span log with a background worker thread that did not attach context. Predict what the unattached thread logs.`,
 files:[{name:`correlated_logs.py`,lang:`py`,code:`import json, logging, threading
from opentelemetry import context as otel_ctx, trace

class TraceCorrelatedFormatter(logging.Formatter):
    def format(self, record):
        span_ctx = trace.get_current_span().get_span_context()
        trace_id = f"{span_ctx.trace_id:032x}" if span_ctx.is_valid else "0" * 32
        span_id = f"{span_ctx.span_id:016x}" if span_ctx.is_valid else "0" * 16
        return json.dumps({
            "level": record.levelname,
            "msg": record.getMessage(),
            "trace_id": trace_id,
            "span_id": span_id,
        })

def spawn_worker(log, propagate_ctx):
    saved = otel_ctx.get_current() if propagate_ctx else None
    def run():
        token = otel_ctx.attach(saved) if saved else None
        try:
            log.error("payment_retry_exhausted")
        finally:
            if token:
                otel_ctx.detach(token)
    t = threading.Thread(target=run); t.start(); t.join()`}],
 hood:`OpenTelemetry stores active span context in thread-local/contextvars storage. Logs emitted inside the span (or in a thread that explicitly attaches the captured context) carry the real 32-hex trace_id and 16-hex span_id, whereas an unattached thread produces all-zero IDs and disappears from trace-to-log correlation queries.`,
 run:{cmd:`$ python correlated_logs.py
{"level":"INFO","msg":"in_request_span","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"7b21c4e98a10f302"}
{"level":"ERROR","msg":"payment_retry_exhausted","trace_id":"00000000000000000000000000000000","span_id":"0000000000000000"}   <- unattached thread!
{"level":"ERROR","msg":"payment_retry_exhausted","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"7b21c4e98a10f302"}   <- context attached`}},

{title:`Expose RED metrics with bounded labels and attach exemplars`,
 what:`Instrument request Rate, Errors, and Duration using a Prometheus Counter and Histogram keyed by the parameterized route template (/v1/orders/{id}), attaching the active trace_id as an exemplar. Predict the time-series count difference between route templates and raw paths across 10,000 orders.`,
 files:[{name:`red_metrics.py`,lang:`py`,code:`from prometheus_client import Counter, Histogram, generate_latest
from prometheus_client.openmetrics.exposition import generate_latest as om_latest

BUCKETS = (0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0)
HTTP_REQS = Counter(
    "http_server_requests_total", "Total HTTP requests",
    ["route", "method", "status_code"],
)
HTTP_DUR = Histogram(
    "http_server_duration_seconds", "HTTP request latency in seconds",
    ["route", "status_code"], buckets=BUCKETS,
)

def record_red(route_template, method, status_code, duration_s, trace_id):
    code = str(status_code)
    HTTP_REQS.labels(route=route_template, method=method, status_code=code).inc()
    HTTP_DUR.labels(route=route_template, status_code=code).observe(
        duration_s, exemplar={"trace_id": trace_id}
    )

def export_openmetrics():
    return om_latest().decode("utf-8")` }],
 hood:`Using the route template /v1/orders/{id} keeps the label space tiny (~56 series across 4 statuses and 12 histogram buckets/sum/count), whereas raw paths across 10,000 IDs explode to 560,000 series. OpenMetrics exposition appends the trace_id exemplar after a # comment on the bucket line, giving zero-cardinality click-through to traces.`,
 run:{cmd:`$ python red_metrics.py
# Bounded route template (10,000 orders, 4 statuses): 56 active time series
# Raw URL path           (10,000 orders, 4 statuses): 560,000 active time series  <-- OOM risk
http_server_requests_total{method="GET",route="/v1/orders/{id}",status_code="504"} 1.0
http_server_duration_seconds_bucket{le="2.5",route="/v1/orders/{id}",status_code="504"} 1.0 # {trace_id="4bf92f3577b34da6a3ce929d0e0e4736"} 2.104 1766415845.1`}},

{title:`Aggregate Histogram buckets across pods vs why Summary quantiles fail`,
 what:`Compare fleet-wide p99 latency calculation across Pod A (100 req/s, p99 = 80 ms) and Pod B (10 req/s, p99 = 900 ms) using PromQL Histogram aggregation versus averaging per-pod Summary quantiles. Predict both numbers.`,
 files:[{name:`fleet_p99.promql`,lang:`log`,code:`# BAD: averaging pre-computed Summary quantiles treats Pod B (10 req/s)
# equally with Pod A (100 req/s) and violates percentile math:
#   avg(checkout_summary_seconds{quantile="0.99"}) -> (0.080 + 0.900) / 2 = 0.490s

# GOOD: sum additive Histogram _bucket rates across all pods first,
# then interpolate the 99th percentile on the combined fleet distribution:
histogram_quantile(
  0.99,
  sum by (le) (
    rate(http_server_duration_seconds_bucket{service="checkout",route="/v1/checkout"}[5m])
  )
)

# Also compute fleet-wide error ratio (RED Errors):
sum(rate(http_server_requests_total{service="checkout",status_code=~"5.."}[5m]))
/
sum(rate(http_server_requests_total{service="checkout"}[5m]))`}],
 hood:`Because percentiles are non-linear, you can never average, sum, or take the max of Summary quantiles across replicas to recover the true fleet p99. Summing Histogram _bucket rates across Pod A and Pod B merges their exact request counts into one fleet histogram before histogram_quantile(0.99, ...) interpolates the true ~180 ms fleet p99.`,
 run:{cmd:`$ promtool query instant http://prometheus:9090 -f fleet_p99.promql
Pod A (100 req/s): local p99 = 0.080s
Pod B ( 10 req/s): local p99 = 0.900s
BAD  avg(summary p99)                         -> 0.490s  (wrong by 2.7x!)
GOOD histogram_quantile(0.99, sum by (le)...) -> 0.182s  (true weighted fleet p99)`}},

{title:`Detect hidden bottlenecks with USE saturation metrics`,
 what:`Query Kubernetes container CPU utilization alongside CFS throttling ratio and application database connection-pool wait queue when checkout p99 spikes to 650 ms while average CPU sits at 58%. Predict which USE signal explains the spike.`,
 files:[{name:`use_saturation.promql`,lang:`log`,code:`# U — Utilization: looks harmlessly below 60%
sum by (pod) (rate(container_cpu_usage_seconds_total{pod=~"checkout-.*"}[5m]))
/
sum by (pod) (kube_pod_container_resource_limits{pod=~"checkout-.*",resource="cpu"})

# S — Saturation (CPU): fraction of 100ms CFS periods throttled by kernel
sum by (pod) (rate(container_cpu_cfs_throttled_periods_total{pod=~"checkout-.*"}[5m]))
/
sum by (pod) (rate(container_cpu_cfs_periods_total{pod=~"checkout-.*"}[5m]))

# S — Saturation (DB pool): requests currently waiting for a DB connection
max by (pod) (db_client_connections_pending_requests{service="checkout"})

# E — Errors: connection acquisition timeouts per second
sum by (pod) (rate(db_client_connections_timeouts_total{service="checkout"}[5m]))`}],
 hood:`Average CPU utilization hides sub-second bursts: a multi-threaded pod with a tight CPU limit burns its 100 ms CFS quota in 20 ms and sits frozen for the remaining 80 ms, driving 41% throttled periods and backing up the DB pool wait queue. Checking USE Saturation catches bottlenecks that Utilization masks.`,
 run:{cmd:`$ promtool query instant http://prometheus:9090 -f use_saturation.promql
pod=checkout-7f9b  cpu_utilization=0.58   cpu_cfs_throttled_ratio=0.41   db_pool_pending=19   db_timeouts_per_s=2.4
# Diagnosis: CPU limit CFS throttling stalled worker threads while holding DB connections.`}},

{title:`Build a resilient OpenTelemetry Collector pipeline with PII redaction`,
 what:`Configure an OpenTelemetry Collector that receives OTLP telemetry, enforces memory_limiter first, masks email addresses and bearer tokens via the transform processor, and batches outbound exports. Predict why processor order determines whether traffic spikes trigger OOMKills.`,
 files:[{name:`otel-collector-gateway.yaml`,lang:`yaml`,code:`receivers:
  otlp:
    protocols:
      grpc: { endpoint: 0.0.0.0:4317 }
      http: { endpoint: 0.0.0.0:4318 }
processors:
  memory_limiter:
    check_interval: 1s
    limit_mib: 1024
    spike_limit_mib: 256
  transform/redact_pii:
    log_statements:
      - context: log
        statements:
          - replace_pattern(body, "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "[REDACTED]")
    trace_statements:
      - context: span
        statements:
          - set(attributes["http.request.header.authorization"], "[REDACTED]") where attributes["http.request.header.authorization"] != nil
  batch:
    send_batch_size: 1024
    timeout: 2s
exporters:
  otlp/backend:
    endpoint: tempo-distributor.observability:4317
service:
  pipelines:
    traces: { receivers: [otlp], processors: [memory_limiter, transform/redact_pii, batch], exporters: [otlp/backend] }
    logs:   { receivers: [otlp], processors: [memory_limiter, transform/redact_pii, batch], exporters: [otlp/backend] }`}],
 hood:`Placing memory_limiter first makes the Collector reject incoming OTLP batches gracefully once memory crosses soft limit (1024 - 256 = 768 MiB) instead of letting batch queues grow until Kubernetes OOMKills the pod. The transform processor acts as a fleet-wide safety net that redacts PII even if one microservice forgets to scrub at the source.`,
 run:{cmd:`$ otelcol-contrib validate --config=otel-collector-gateway.yaml
config valid: receivers=[otlp] processors=[memory_limiter, transform/redact_pii, batch] exporters=[otlp/backend]
# Under 5x spike: memory_limiter sheds load at 768 MiB soft limit -> 0 OOMKills`}},

{title:`Deploy two-tier tail-based sampling routed consistently by traceID`,
 what:`Split tracing collection into a stateless gateway tier using the loadbalancing exporter (routing_key: traceID) and a stateful tail-sampling tier that retains 100% of error spans, 100% of traces slower than 500 ms, and 2% of baseline traffic. Predict why round-robin breaks tail sampling.`,
 files:[{name:`tier1-loadbalancer.yaml`,lang:`yaml`,code:`receivers:
  otlp:
    protocols: { grpc: { endpoint: 0.0.0.0:4317 } }
processors:
  memory_limiter: { check_interval: 1s, limit_mib: 512, spike_limit_mib: 128 }
exporters:
  loadbalancing:
    routing_key: traceID
    protocol:
      otlp: { tls: { insecure: true } }
    resolver:
      dns: { hostname: otel-tail-sampler-headless.observability.svc.cluster.local }
service:
  pipelines:
    traces: { receivers: [otlp], processors: [memory_limiter], exporters: [loadbalancing] }`},
  {name:`tier2-tail-sampler.yaml`,lang:`yaml`,code:`receivers:
  otlp:
    protocols: { grpc: { endpoint: 0.0.0.0:4317 } }
processors:
  memory_limiter: { check_interval: 1s, limit_mib: 2048, spike_limit_mib: 512 }
  tail_sampling:
    decision_wait: 10s
    num_traces: 100000
    policies:
      - { name: keep-errors,   type: status_code,   status_codes: [ERROR] }
      - { name: keep-slow,     type: latency,       threshold_ms: 500 }
      - { name: keep-baseline, type: probabilistic, sampling_percentage: 2 }
  batch: { send_batch_size: 1024, timeout: 2s }
exporters:
  otlp/traces: { endpoint: tempo.observability:4317 }
service:
  pipelines:
    traces: { receivers: [otlp], processors: [memory_limiter, tail_sampling, batch], exporters: [otlp/traces] }`}],
 hood:`A trace spans multiple services, so plain round-robin load balancing scatters sibling spans across different tail-sampling pods—causing healthy spans to be dropped before the error span is ever seen. Consistent hashing on traceID in Tier 1 guarantees every span of a trace lands on the same Tier 2 pod for complete policy evaluation.`,
 run:{cmd:`$ otelcol-contrib validate --config=tier1-loadbalancer.yaml && otelcol-contrib validate --config=tier2-tail-sampler.yaml
tier1 -> consistent hash routing_key=traceID across 3 tail-sampler pods
tier2 -> 25,000 traces/s ingested | 100% errors kept | 100% >500ms kept | 2% healthy kept -> 96.8% storage reduction`}},

{title:`Write Prometheus SLO recording rules and multi-window burn-rate alerts`,
 what:`Define error-ratio recording rules for a 99.9% monthly checkout availability SLO (error budget = 0.001) and configure multi-window multi-burn-rate alerts: fast burn (14.4x over 1h and 5m) for paging, and slow burn (3x over 1d and 2h) for tickets. Predict the burn rate and budget exhaustion time at 1.44% errors.`,
 files:[{name:`checkout-slo-rules.yaml`,lang:`yaml`,code:`groups:
  - name: checkout_slo_recording
    interval: 30s
    rules:
      - record: sli:checkout_error_ratio:rate5m
        expr: sum(rate(http_server_requests_total{service="checkout",status_code=~"5.."}[5m])) / sum(rate(http_server_requests_total{service="checkout"}[5m]))
      - record: sli:checkout_error_ratio:rate1h
        expr: sum(rate(http_server_requests_total{service="checkout",status_code=~"5.."}[1h])) / sum(rate(http_server_requests_total{service="checkout"}[1h]))
      - record: sli:checkout_error_ratio:rate2h
        expr: sum(rate(http_server_requests_total{service="checkout",status_code=~"5.."}[2h])) / sum(rate(http_server_requests_total{service="checkout"}[2h]))
      - record: sli:checkout_error_ratio:rate1d
        expr: sum(rate(http_server_requests_total{service="checkout",status_code=~"5.."}[1d])) / sum(rate(http_server_requests_total{service="checkout"}[1d]))
  - name: checkout_slo_alerts
    rules:
      - alert: CheckoutErrorBudgetFastBurn
        expr: sli:checkout_error_ratio:rate1h > (14.4 * 0.001) and sli:checkout_error_ratio:rate5m > (14.4 * 0.001)
        labels: { severity: page, service: checkout }
        annotations:
          summary: "Checkout burning 30d error budget at >14.4x (2% budget/hr)"
          runbook_url: "https://runbooks.internal/checkout-slo-burn"
      - alert: CheckoutErrorBudgetSlowBurn
        expr: sli:checkout_error_ratio:rate1d > (3 * 0.001) and sli:checkout_error_ratio:rate2h > (3 * 0.001)
        labels: { severity: ticket, service: checkout }
        annotations:
          summary: "Checkout burning 30d error budget at >3x (10% budget/day)"`}],
 hood:`At 1.44% 5xx errors against a 0.1% error budget, burn rate is 14.4x—consuming 2% of the entire 30-day budget every hour and exhausting it in 50 hours. Requiring both the long window (1h) and short confirmation window (5m) prevents waking on-call for brief self-healing spikes and resets the alert within 5 minutes after mitigation.`,
 run:{cmd:`$ promtool check rules checkout-slo-rules.yaml
Checking checkout-slo-rules.yaml
  SUCCESS: 6 rules found
# Simulation @ 1.44% 5xx: burn_rate=14.4x -> budget_exhaustion=50h -> FIRING CheckoutErrorBudgetFastBurn (severity=page)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'observability-q-01',short:`Signal correlation`,q:`Which practice most reliably connects a latency spike on a metric dashboard to the exact failing downstream span and its application logs?`,
 opts:[
  "Attach trace_id exemplars to histogram buckets and inject trace_id/span_id into JSON logs",
  "Synchronize every container clock to sub-millisecond NTP accuracy so timestamp log searches line up exactly across all pods",
  "Store the full raw trace_id as a standard Prometheus label on every HTTP request counter and duration histogram bucket",
  "Switch all services to DEBUG logging in production so every function entry and exit prints the current order number"
 ],ans:0,
 exp:`Exemplars link histogram spikes to concrete traces without adding label cardinality, and injecting trace_id/span_id into structured logs lets you pull the exact log lines for that trace deterministically.`},

{id:'observability-q-02',short:`Structured logs`,q:`Why should services emit structured JSON logs with allow-listed fields instead of interpolated plain-text log lines?`,
 opts:[
  "JSON logs are automatically compressed by the Linux kernel before they ever touch disk or stdout buffers",
  "Query engines index typed keys directly without fragile regexes, and allow-lists stop accidental PII dumps",
  "Plain-text log lines cannot include UTC timestamps or severity levels when running inside Kubernetes containers",
  "OpenTelemetry strictly refuses to forward logs unless every single line contains at least twenty nested JSON attributes"
 ],ans:1,
 exp:`Structured JSON gives stable typed keys for fast filtering and aggregation, while explicit field allow-lists paired with scrubbing prevent secrets and PII from leaking into logs.`},

{id:'observability-q-03',short:`Counter vs Gauge`,q:`Which Prometheus metric type is appropriate for tracking the total number of HTTP 500 errors since process startup?`,
 opts:[
  "A Gauge, because error counts naturally go up during incidents and drop back down whenever traffic decreases",
  "A Summary with a 0.99 quantile, because error rates should always be tracked as tail percentiles per pod",
  "A Counter queried with rate() or increase(), because it only increases and handles process restarts cleanly",
  "An Exemplar ring buffer without a parent metric, because errors are rare events that do not need aggregation"
 ],ans:2,
 exp:`Monotonically increasing totals belong in a Counter; PromQL functions like rate() and increase() automatically detect and account for counter resets when pods restart.`},

{id:'observability-q-04',short:`Histogram vs Summary`,q:`Checkout runs on 20 pods with uneven traffic. Why does a Prometheus Histogram give an accurate fleet-wide p99 while a Summary does not?`,
 opts:[
  "Summaries cannot be scraped over HTTPS endpoints when Kubernetes pods sit behind a service mesh sidecar",
  "Histograms always calculate exact percentiles with zero approximation error regardless of bucket configuration",
  "Summaries reset their quantiles back to zero on every single scrape, whereas Histograms persist across reboots",
  "Histogram _bucket counters sum cleanly across pods, whereas Summary quantiles cannot be averaged"
 ],ans:3,
 exp:`You cannot mathematically average or sum percentiles across replicas. Summing Histogram _bucket rates across all 20 pods merges the distributions first so histogram_quantile(0.99, ...) yields the real fleet p99.`},

{id:'observability-q-05',short:`RED method`,q:`Which three signals make up the RED method for monitoring request-driven microservices?`,
 opts:[
  "Rate, Errors, and Duration",
  "Retries, Exceptions, and Disk throughput across every host in the cluster",
  "Replication lag, Event queue depth, and Database lock contention",
  "Resources, Efficiency, and Deployment frequency measured per engineering team"
 ],ans:0,
 exp:`RED stands for Rate (requests/sec), Errors (failed requests/sec or ratio), and Duration (latency distribution)—capturing service health from the caller's point of view.`},

{id:'observability-q-06',short:`USE saturation`,q:`A Kubernetes pod's average CPU utilization is 55%, yet request p99 jumped 10x. Which USE metric most likely reveals the hidden bottleneck?`,
 opts:[
  "Total disk capacity allocated to the persistent volume claim attached to the pod",
  "Saturation, like CFS CPU throttling or DB connection-pool wait queue depth",
  "Average memory utilization across all idle worker nodes in a different availability zone",
  "Total number of container images cached locally by the kubelet daemon on that node"
 ],ans:1,
 exp:`USE Saturation measures work forced to wait for a resource. Tight Kubernetes CPU limits frequently cause severe CFS throttling on bursty traffic even while average CPU utilization looks low.`},

{id:'observability-q-07',short:`Cardinality bomb`,q:`Adding which label to http_server_requests_total is most likely to cause a Prometheus TSDB cardinality explosion and OOM crash?`,
 opts:[
  "http_method with values GET, POST, PUT, PATCH, and DELETE across the API surface",
  "status_class grouped into 2xx, 3xx, 4xx, and 5xx buckets for SLO error budgets",
  "user_id or raw URL paths (/v1/orders/98412) with unbounded distinct values",
  "route set to a normalized Express or FastAPI template such as /v1/orders/{id}"
 ],ans:2,
 exp:`Time-series count grows as the Cartesian product of label values. Unbounded identifiers like user_id or unparameterized URLs create millions of series and exhaust Prometheus RAM.`},

{id:'observability-q-08',short:`Span errors`,q:`Inside a manual OpenTelemetry span, a downstream payment call raises TimeoutError. What should your instrumentation do before re-raising?`,
 opts:[
  "Swallow the exception silently so the span exports with StatusCode.OK and avoids alerting downstream teams",
  "Delete the current span from the tracer context so incomplete spans never reach the Collector pipeline",
  "Generate a brand-new random trace_id so the failed attempt is isolated from the caller's original request",
  "Call span.record_exception(exc) and set span status to StatusCode.ERROR so UIs and tail samplers flag it"
 ],ans:3,
 exp:`Recording the exception attaches a structured event with the stack trace, and setting StatusCode.ERROR ensures trace UIs highlight the failing span and tail-sampling error policies keep the trace.`},

{id:'observability-q-09',short:`W3C traceparent`,q:`In the W3C header traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01, what are the four hyphen-separated fields?`,
 opts:[
  "version, trace-id, parent-id (span-id), and trace-flags",
  "protocol, service-name-hash, pod-replica-id, and total hop count across the service mesh",
  "environment-code, request-timestamp, parent-trace-id, and client retry attempt number",
  "schema-id, customer-tenant-id, correlation-uuid, and compression algorithm identifier"
 ],ans:0,
 exp:`W3C Trace Context specifies version (00), 16-byte trace-id (32 hex), 8-byte parent-id (16 hex), and 1-byte trace-flags (01 indicates sampled).`},

{id:'observability-q-10',short:`Async queues`,q:`A Checkout service publishes a Kafka event consumed by Fulfillment, but Fulfillment's spans start a separate root trace. What is missing?`,
 opts:[
  "Kafka partitions must be reduced to 1 so all messages travel in strict chronological order",
  "Injecting traceparent into Kafka message headers and extracting it on consume",
  "Switching Prometheus scrape_interval from 15 seconds to 1 second across all Kafka broker pods",
  "Enabling gzip compression on the Kafka topic so OpenTelemetry auto-discovers the producer's PID"
 ],ans:1,
 exp:`Async brokers do not automatically forward HTTP headers; the producer must call propagate.inject() into message headers and the consumer must call propagate.extract() to link its child span (or span link).`},

{id:'observability-q-11',short:`Head sampling`,q:`What is the main drawback of using 1% probabilistic head-based sampling at the API gateway?`,
 opts:[
  "It requires buffering every completed span in Collector memory for ten seconds before exporting anything",
  "It breaks W3C traceparent propagation whenever a request crosses more than two backend microservices",
  "Deciding before execution finishes drops 99% of rare 500 errors and latency spikes",
  "It doubles application CPU usage because every downstream service has to recompute the sampling hash"
 ],ans:2,
 exp:`Head-based sampling decides up front before outcomes are known, so rare errors and unexpected slow requests are dropped at the same 99% rate as routine healthy requests.`},

{id:'observability-q-12',short:`Tail sampling`,q:`Why must a scaled OpenTelemetry tail-sampling deployment place a traceID load-balancing tier in front of the tail-sampling replicas?`,
 opts:[
  "Because the OTLP/gRPC protocol only allows a single TCP connection between an application pod and the Collector",
  "Because Prometheus refuses to scrape metrics from Collector pods unless spans are hashed by traceID first",
  "Because traceID hashing encrypts span attributes in transit before they reach the observability backend",
  "So every span belonging to the same trace lands on the exact same sampler replica to evaluate the full trace"
 ],ans:3,
 exp:`Tail sampling evaluates policies over the entire trace (e.g., did any downstream span error?). If spans scatter across replicas, replicas seeing only healthy spans drop them and leave broken traces.`},

{id:'observability-q-13',short:`Collector order`,q:`In an OpenTelemetry Collector pipeline, which processor should be listed first to prevent OOMKills during sudden telemetry spikes?`,
 opts:[
  "memory_limiter, so backpressure triggers before downstream processors queue unbounded data",
  "batch, so spans are immediately compressed into large memory buffers before any limits run",
  "tail_sampling, so every incoming trace can be held in RAM for thirty seconds before checking limits",
  "attributes, so label transformations run at full speed even when container memory is already at 99%"
 ],ans:0,
 exp:`memory_limiter must run first in the processor pipeline so it can drop/refuse incoming batches gracefully once soft memory limits are crossed, protecting the Collector pod from OOMKill.`},

{id:'observability-q-14',short:`Exemplars`,q:`Why can Prometheus attach trace_id exemplars to histogram buckets without triggering a high-cardinality explosion?`,
 opts:[
  "Prometheus strips the last 16 hex characters from trace_id so all traces hash into just 16 buckets",
  "Exemplars live in a fixed-size circular buffer alongside buckets rather than creating new time series",
  "Exemplars are only written to local application stdout and are never scraped by the Prometheus server",
  "Prometheus automatically converts every exemplar string into a single floating-point gauge per pod"
 ],ans:1,
 exp:`Exemplars are stored out-of-band in a bounded ring buffer separate from the TSDB series index, preserving trace jump links with zero additional series cardinality.`},

{id:'observability-q-15',short:`Error budget`,q:`An API has a 99.9% monthly availability SLO (30 days = 720 hours). If the error rate is 1.44%, what is the burn rate and time to exhaust the entire budget?`,
 opts:[
  "Burn rate is 1.44x, exhausting the entire 30-day error budget in approximately 500 hours",
  "Burn rate is 7.2x, exhausting the entire 30-day error budget in approximately 100 hours",
  "Burn rate is 14.4x, exhausting the entire 30-day error budget in 50 hours (2% per hour)",
  "Burn rate is 144x, exhausting the entire 30-day error budget in exactly 5 hours"
 ],ans:2,
 exp:`A 99.9% SLO gives a 0.1% (0.001) error budget. An error rate of 1.44% (0.0144) is 14.4x the budget; 720 hours / 14.4 = 50 hours to burn 100% of the monthly budget (2% per hour).`},

{id:'observability-q-16',short:`Multi-window alerts`,q:`Why do Google SRE multi-window burn-rate alerts require BOTH a long window (e.g., 1h) AND a short window (e.g., 5m) to exceed the burn threshold?`,
 opts:[
  "Because Prometheus PromQL syntax requires at least two rate() expressions inside every alerting rule",
  "So that the alert automatically waits a full 65 minutes before waking the on-call engineer during outages",
  "Because short windows measure latency SLIs while long windows can only evaluate HTTP 5xx error counts",
  "To suppress brief-blip noise while letting alerts reset quickly after mitigation"
 ],ans:3,
 exp:`A long window alone stays firing for nearly an hour after you fix an outage; pairing it with a short confirmation window (typically 1/12th the length) guarantees fast reset and avoids brief-blip noise.`},

{id:'observability-q-17',short:`Alert fatigue`,q:`Which alert is the best candidate to wake an on-call engineer via a high-urgency page at 3 a.m.?`,
 opts:[
  "Checkout 5xx error budget burning at >14.4x over both 1h and 5m windows",
  "One stateless checkout pod out of twenty restarted once after a routine node drain",
  "Average CPU utilization across the checkout deployment briefly touched 82% for 45 seconds",
  "A batch analytics job took 9 minutes instead of its usual 7 minutes with no user impact"
 ],ans:0,
 exp:`Pages should be reserved for actionable user-facing symptoms (like fast SLO error-budget burn) or imminent hard exhaustion; cause metrics like brief CPU spikes or single pod restarts belong on dashboards.`},

{id:'observability-q-18',short:`PII defense`,q:`What is the most reliable strategy to prevent customer emails and JWT tokens from landing in observability storage across 40 microservices?`,
 opts:[
  "Rely on code review comments alone and run a manual regex cleanup script once a month",
  "Allow-list safe fields with app-level scrubbing plus a Collector redaction processor as a safety net",
  "Turn off all application logs and trace attributes in production and keep only anonymous HTTP counters",
  "Grant observability dashboard access only to staff engineers so fewer people can see leaked credentials"
 ],ans:1,
 exp:`Defense-in-depth combines source-level allow-listing and redaction with centralized OpenTelemetry Collector transform/redaction processors so no service can accidentally export raw PII.`},

{id:'observability-q-19',short:`Collector decouple`,q:`What is the primary architectural benefit of exporting OTLP telemetry through an OpenTelemetry Collector instead of directly from apps to a vendor SaaS?`,
 opts:[
  "It eliminates the need to instrument application code with OpenTelemetry SDKs or span contexts",
  "It guarantees zero network latency between microservices because spans bypass TCP sockets completely",
  "Apps stay vendor-neutral while redaction, retries, batching, and sampling are managed centrally",
  "It automatically fixes high-cardinality SQL queries inside the application's database driver"
 ],ans:2,
 exp:`The Collector acts as a central telemetry pipeline: apps speak standard OTLP once, while operators manage vendor routing, PII scrubbing, tail sampling, buffering, and batching without redeploying services.`},

{id:'observability-q-20',short:`Log correlation`,q:`A background worker thread logs an error during a traced request, yet its JSON log shows trace_id="00000000000000000000000000000000". Why?`,
 opts:[
  "OpenTelemetry intentionally zeroes out trace_id on ERROR logs to avoid leaking internal span identifiers",
  "The worker ran inside a healthy request, and all-zero trace IDs indicate HTTP 200 responses",
  "JSON serializers cannot format 128-bit hexadecimal strings without a custom Collector transform rule",
  "The active OpenTelemetry context was not captured and attached to the new thread before logging"
 ],ans:3,
 exp:`Span context lives in thread-local/contextvars storage; spawning a raw thread without capturing and attaching the parent OpenTelemetry context yields an invalid (all-zero) SpanContext.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'observability-d-01',title:`Prometheus OOM-killed 20 minutes after a new checkout deploy`,
 symptom:`prometheus-0 OOMKilled (Exit Code 137, 64 GiB limit exceeded)
TSDB head_series jumped from 180,000 to 14,200,000 in 18 minutes.
Top series metric: http_server_requests_total`,
 file:`middleware.py`,lang:`py`,code:`@app.middleware("http")
async def record_metrics(request, call_next):
    res = await call_next(request)
    # look here: raw path and user_id attached directly to Prometheus Counter
    HTTP_REQS.labels(path=request.url.path, user_id=request.state.user_id, status=res.status_code).inc()
    return res`,
 opts:[
  "Unbounded user_id and raw URL path labels exploded TSDB cardinality",
  "The Prometheus scrape_interval of 15 seconds is far too fast for a Counter metric",
  "HTTP_REQS should be a Gauge instead of a Counter so Prometheus drops old values",
  "The middleware calls inc() after call_next(), which double-counts every request"
 ],ans:0,
 exp:`Every unique (path, user_id, status) tuple creates a permanent time series. Replace raw path with the route template (/v1/orders/{id}), drop user_id from metrics, and record user_id on spans/logs.`},

{id:'observability-d-02',title:`Dashboard showed healthy 120 ms p99 while 15% of customers timed out`,
 symptom:`Pod A (200 req/s): local p99 = 0.06s   Pod B (200 req/s): local p99 = 0.06s
Pod C (bad zone, 60 req/s): local p99 = 2.40s
Dashboard card: avg(checkout_latency_seconds{quantile="0.99"}) -> 0.84s (or lower across 20 pods: 0.17s)`,
 file:`metrics.py`,lang:`py`,code:`# look here: exporting pre-calculated per-pod quantiles across a 20-pod fleet
CHECKOUT_LATENCY = Summary("checkout_latency_seconds", "Checkout duration", ["route"])
CHECKOUT_LATENCY.labels(route="/v1/checkout").observe(elapsed_s)`,
 opts:[
  "Summary observations must be recorded in milliseconds rather than seconds for PromQL",
  "Summary quantiles cannot be aggregated across pods; switch to Histogram buckets",
  "The Grafana panel needs sum() instead of avg() over the Summary quantile series",
  "Pod C's clock drifted by two seconds, which shifted its Summary quantile calculation"
 ],ans:1,
 exp:`Pre-calculated per-pod Summary quantiles cannot be averaged or summed to get a valid fleet percentile. Switch to a Histogram and compute histogram_quantile(0.99, sum by (le) (rate(..._bucket[5m]))).`},

{id:'observability-d-03',title:`Distributed traces snap in half at the Kafka order queue`,
 symptom:`Trace UI shows two unrelated traces for every checkout:
  Trace 1: gateway -> checkout -> kafka.produce (ends)
  Trace 2: fulfillment.consume -> warehouse.reserve (brand-new trace_id)`,
 file:`events.py`,lang:`py`,code:`def publish_order_created(order):
    # look here: payload sent without propagating W3C trace context into headers
    kafka_producer.send("orders.created", value=json.dumps(order).encode())`,
 opts:[
  "Kafka topics must use JSON Schema Registry before OpenTelemetry can link spans",
  "Fulfillment is running a different programming language than Checkout, breaking trace IDs",
  "W3C traceparent was never injected into Kafka headers or extracted by the consumer",
  "Tail-based sampling dropped the link between the producer and consumer spans"
 ],ans:2,
 exp:`Async message brokers do not propagate HTTP headers automatically. Inject W3C traceparent via propagate.inject() into Kafka message headers on produce and extract it on consume.`},

{id:'observability-d-04',title:`Tail-sampled error traces arrive missing their gateway and checkout spans`,
 symptom:`Error trace 9a1f...3c02 in Tempo shows ONLY 1 orphan span: payments.charge (504 ERROR).
Gateway and checkout spans for the same trace_id vanished across 3 Collector replicas.`,
 file:`k8s-collector-svc.yaml`,lang:`yaml`,code:`apiVersion: v1
kind: Service
metadata: { name: otel-tail-sampler }
spec:
  type: ClusterIP   # look here: plain round-robin Service directly in front of tail_sampling replicas
  ports: [{ port: 4317, targetPort: 4317 }]`,
 opts:[
  "The tail_sampling decision_wait of 10 seconds is too long for HTTP 504 errors",
  "OTLP/gRPC cannot send parent and child spans over the same Kubernetes ClusterIP port",
  "Gateway and checkout services forgot to set StatusCode.OK on their healthy spans",
  "Round-robin split sibling spans across replicas; route spans by traceID"
 ],ans:3,
 exp:`With round-robin load balancing, replicas receiving only healthy gateway/checkout spans drop them because they never saw payments' ERROR span. Put a gateway Collector with loadbalancing (routing_key: traceID) in front.`},

{id:'observability-d-05',title:`Security audit finds raw Bearer tokens and customer emails in Loki`,
 symptom:`Loki query {service="checkout-api"} returns:
  "msg":"auth failed for alice@acme.io with Authorization: Bearer eyJhbG..."
Audit flagged 1.2M exposed log lines over 30 days.`,
 file:`auth_handler.py`,lang:`py`,code:`except AuthError as exc:
    # look here: interpolating raw user email and Authorization header into log text
    log.error(f"auth failed for {req.json().get('email')} with Authorization: {req.headers.get('authorization')}")`,
 opts:[
  "Raw PII and headers were logged without allow-listing or Collector redaction",
  "Loki requires TLS 1.3 encryption enabled on its HTTP push endpoint to hide tokens",
  "The log level was ERROR instead of WARN, which skips Loki's built-in PII masker",
  "The OpenTelemetry SDK forgot to attach a trace_id to the authentication error log"
 ],ans:0,
 exp:`Never log raw credentials or PII; use allow-listed structured fields with app-level scrubbing and add an OpenTelemetry Collector transform/redaction processor as a central safety net.`},

{id:'observability-d-06',title:`On-call receives 45 pages a week with zero customer impact`,
 symptom:`PagerDuty weekly report: 45 pages triggered, 43 auto-resolved within 2 minutes.
Top alert: "CheckoutPodHighCPU" (38 pages). Checkout 99.9% SLO remained 99.98% all week.`,
 file:`alerts.yaml`,lang:`yaml`,code:`- alert: CheckoutPodHighCPU
  # look here: paging directly on short-window host/pod CPU cause metric
  expr: rate(container_cpu_usage_seconds_total{app="checkout"}[1m]) > 0.80
  labels: { severity: page }`,
 opts:[
  "The Kubernetes autoscaler is broken and should be disabled during peak traffic hours",
  "Paging on a noisy cause metric (1m CPU) instead of user-facing SLO burn rate",
  "Prometheus is evaluating the alert rule every 30 seconds instead of every 5 seconds",
  "The threshold should be changed from 0.80 to 0.75 so engineers react even earlier"
 ],ans:1,
 exp:`Brief CPU bursts without user impact are normal autoscaling behavior. Demote CPU utilization to diagnostic dashboards and page only on user-facing symptoms like multi-window SLO burn rates.`},

{id:'observability-d-07',title:`Error logs from an async retry worker vanish from trace correlation`,
 symptom:`Trace 4bf9...4736 shows checkout failing after retries,
but Loki query {trace_id="4bf9...4736"} returns zero lines from the retry worker.
Worker logs appear with "trace_id":"00000000000000000000000000000000".`,
 file:`retry_worker.py`,lang:`py`,code:`def schedule_retry(order_id):
    # look here: spawning a new thread without propagating OpenTelemetry context
    threading.Thread(target=run_payment_retry, args=(order_id,)).start()`,
 opts:[
  "Python's logging module strips trace_id fields whenever level is set to ERROR",
  "The trace_id was sampled out by head-based sampling, which overwrites it with zeroes",
  "The new thread has no attached OTel context, so current_span returns all-zero IDs",
  "Loki drops hexadecimal trace IDs longer than 16 characters unless base64-encoded"
 ],ans:2,
 exp:`OpenTelemetry context does not cross raw Python threads automatically. Capture context with otel_ctx.get_current() in the caller and attach/detach it inside the worker thread.`},

{id:'observability-d-08',title:`A 0.2% checkout 500 bug has almost zero traces in the trace UI`,
 symptom:`Prometheus shows 400 HTTP 500s on POST /v1/checkout over the past 10 minutes.
Trace UI finds only 3 error traces total across the entire window.`,
 file:`otel-env.yaml`,lang:`yaml`,code:`env:
  # look here: 1% head sampling decides at ingress before the 500 error happens
  - name: OTEL_TRACES_SAMPLER
    value: parentbased_traceidratio
  - name: OTEL_TRACES_SAMPLER_ARG
    value: "0.01"`,
 opts:[
  "The trace backend's retention policy deleted the other 397 error traces within 10 minutes",
  "The HTTP middleware forgot to flush its batch span processor before returning 500",
  "parentbased_traceidratio only samples GET requests and ignores POST endpoints by default",
  "1% head-based sampling drops 99% of errors up front; use tail-based sampling for errors"
 ],ans:3,
 exp:`Head sampling decides before the request executes, discarding 99% of errors along with healthy traffic (1% of 400 = ~4 traces). Use tail-based sampling in the Collector to retain 100% of ERROR traces.`},

{id:'observability-d-09',title:`OpenTelemetry Collector enters CrashLoopBackOff during traffic spikes`,
 symptom:`otel-collector-gateway pods OOMKilled repeatedly whenever traffic doubles.
Logs show no memory_limiter backpressure warnings before Exit Code 137.`,
 file:`collector.yaml`,lang:`yaml`,code:`service:
  pipelines:
    traces:
      receivers: [otlp]
      # look here: batch processor runs before memory_limiter
      processors: [batch, memory_limiter]
      exporters: [otlp/tempo]`,
 opts:[
  "batch queues unbounded memory before memory_limiter runs; put memory_limiter first",
  "The otlp receiver cannot handle gRPC traffic spikes without switching to HTTP/1.1",
  "Exporters must be listed inside the processors array for backpressure to activate",
  "memory_limiter only protects metrics pipelines and has no effect on trace pipelines"
 ],ans:0,
 exp:`Processor order matters: when batch runs ahead of memory_limiter, incoming spikes fill batch queues in RAM until the container OOMKills. Always place memory_limiter first.`},

{id:'observability-d-10',title:`A steady 0.4% error leak burned the whole monthly SLO budget with no alert`,
 symptom:`Monthly 99.9% checkout SLO dropped to 99.6% (100% of error budget exhausted in 7.5 days).
Alert history: 0 pages, 0 tickets fired all week.`,
 file:`slo-alerts.yaml`,lang:`yaml`,code:`- alert: CheckoutHighErrors
  # look here: high static 1-minute threshold misses slow multi-day budget leaks
  expr: sum(rate(http_server_requests_total{status_code=~"5.."}[1m])) / sum(rate(http_server_requests_total[1m])) > 0.02
  labels: { severity: page }`,
 opts:[
  "The PromQL denominator must exclude 5xx requests so the error percentage scales higher",
  "A static 2% threshold misses a 4x slow burn; add multi-window slow-burn SLO alerts",
  "Prometheus counters wrap around after 7 days unless manually reset every Sunday",
  "A 99.9% SLO allows up to 1.0% error rate, so 0.4% was still inside the error budget"
 ],ans:1,
 exp:`Against a 0.1% error budget, a 0.4% error rate is a 4x burn rate that drains a 30-day budget in 7.5 days while staying well below a static 2% threshold. Pair fast-burn pages with slow-burn (e.g., 3x over 1d/2h) alerts.`}
];
