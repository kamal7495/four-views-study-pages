/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'lambda-lifecycle',short:'Lambda lifecycle',title:`Lambda execution model: Init, Invoke, and warm reuse`,
 body:[
  `Every AWS Lambda invocation runs inside an isolated Firecracker microVM that moves through three phases: [[INIT]] (download code, start the runtime, execute top-level module code), [[INVOKE]] (run your handler against one event at a time), and [[SHUTDOWN]] (reclaim the microVM after an idle period). One execution environment handles strictly one concurrent request at a time—concurrency scales horizontally by spinning up additional microVMs, never by threading two invocations into the same handler instance.`,
  `Because AWS freezes and reuses warm environments across subsequent invocations, anything created at module scope—[[boto3]] clients, DynamoDB table handles, HTTP connection pools, or read-only reference files in [[/tmp]]—persists across warm calls and saves tens to hundreds of milliseconds per request. The flip side is state isolation: mutable request-scoped globals (like a module-level list or user cache) leak data from one caller into the next warm invocation.`],
 analogy:`Like a food truck prep kitchen: you turn on the grill and stock spices once when opening the window (INIT), cook one order at a time while the grill stays hot (INVOKE), and never leave the last customer's receipt on the next plate.`,
 codes:[
  {file:'Instead of: creating SDK clients inside the handler and mutating globals',lang:'py',code:`import boto3
CACHE = []                                          # leaks across warm invokes

def handler(event, context):
    ddb = boto3.resource("dynamodb").Table("Orders") # cold TCP/TLS setup every call
    CACHE.append(event["orderId"])
    return {"seen": len(CACHE)}`},
  {file:'Try: init stateless clients at module scope, keep request state local',lang:'py',code:`import os, boto3

TABLE = boto3.resource("dynamodb").Table(os.environ["ORDERS_TABLE"])  # reused when warm

def handler(event, context):
    order_id = event["orderId"]                      # strictly local to this invoke
    item = TABLE.get_item(Key={"PK": f"ORDER#{order_id}", "SK": "META"}).get("Item")
    return {"found": bool(item)}`}],
 say:`Lambda executes one request per microVM and freezes the environment between invokes, so I initialize SDK clients and pools at module scope while keeping all request state strictly local.`},

{id:'cold-starts',short:'Cold starts, CPU',title:`Cold starts, memory-to-CPU scaling, SnapStart, and Provisioned Concurrency`,
 body:[
  `A cold start happens whenever a request needs a brand-new microVM and pays the full [[INIT]] penalty (typically 100–300 ms for Python/Node, up to 1–3 s for JVM frameworks). In Lambda you do not configure CPU directly—vCPU scales linearly with configured memory, hitting 1 full vCPU at [[1,769 MB]] and up to 6 vCPUs at 10,240 MB. For CPU-bound workloads (JSON parsing, crypto, image/PDF work), bumping memory from 128 MB to 1,769 MB often cuts duration by 6x–10x at roughly the same or lower GB-second bill, and switching to [[arm64]] (Graviton2) improves price-performance by ~20%.`,
  `When tail latency still matters on bursty traffic, you have two AWS-native weapons. [[SnapStart]] (supported on Java, Python, and .NET published versions) snapshots the initialized Firecracker memory and disk state at deploy time and restores microVMs in milliseconds at no idle concurrency fee—just refresh PRNG seeds, short-lived tokens, or network sockets in restore hooks. [[Provisioned Concurrency]] keeps a fixed pool of pre-initialized environments warm 24/7 (or on an Application Auto Scaling schedule) when you need near-zero cold starts for runtimes or custom containers outside SnapStart.`],
 analogy:`Memory is both the size of the engine and the fuel tank: a tiny 128 MB scooter crawls uphill slowly and burns nearly the same total fare as a 1,769 MB sedan that finishes in a fraction of the time.`,
 codes:[
  {file:'Instead of: 128 MB memory and a 5-minute EventBridge ping warmer',lang:'yaml',code:`CheckoutFn:
  Type: AWS::Serverless::Function
  Properties:
    Runtime: java21
    MemorySize: 128          # ~0.07 vCPU; slow INIT and slow request
    # Pinging once every 5 min only warms 1 microVM, not a 400-RPS burst`},
  {file:'Try: right-sized arm64 memory + SnapStart (or scheduled Provisioned Concurrency)',lang:'yaml',code:`CheckoutFn:
  Type: AWS::Serverless::Function
  Properties:
    Runtime: java21
    Architectures: [arm64]
    MemorySize: 1769         # 1 full vCPU for fast execution
    AutoPublishAlias: live
    SnapStart:
      ApplyOn: PublishedVersions`}],
 say:`vCPU scales linearly with Lambda memory up to 1 vCPU at 1,769 MB, so I tune memory with Power Tuning and eliminate tail cold starts with SnapStart or scheduled Provisioned Concurrency rather than ping warmers.`},

{id:'api-gateway',short:'API Gateway',title:`API Gateway: HTTP API vs REST API, authorizers, and throttling`,
 body:[
  `Amazon API Gateway offers two HTTP flavors with a clear trade-off. [[HTTP API]] (v2) is faster, simpler, and roughly 70% cheaper per million requests, with native OIDC/Cognito [[JWT authorizers]] and Lambda authorizers—make it your default for modern microservices. Reach for [[REST API]] (v1) specifically when you need features HTTP API lacks: AWS WAF attachment, API keys with per-client Usage Plans, JSON Schema request validation, response caching, VTL mapping templates, or Private APIs behind VPC endpoints.`,
  `Both gateway types enforce a hard [[29-second]] integration timeout (though REST API can request a quota increase beyond 29s at the cost of holding connections open) and protect backends using token-bucket throttling (steady-state rate plus burst capacity) at the account, stage, and route level. Rejected calls return [[429 Too Many Requests]] or [[401/403]] at the edge before Lambda is ever invoked or billed.`],
 analogy:`HTTP API is an express toll lane with automated tag reading; REST API is a full customs checkpoint with baggage X-rays (WAF), quota books (Usage Plans), and form inspectors (request validators).`,
 codes:[
  {file:'Instead of: parsing JWTs and rate-limiting inside Lambda on every request',lang:'py',code:`def handler(event, context):
    token = event["headers"].get("authorization", "")
    claims = verify_jwt_with_jwks_http_call(token)   # billed Lambda time even for invalid/abusive callers
    if too_many_requests(claims["sub"]):
        return {"statusCode": 429, "body": "slow down"}`},
  {file:'Try: HTTP API native JWT authorizer + route throttling before Lambda',lang:'yaml',code:`OrdersHttpApi:
  Type: AWS::Serverless::HttpApi
  Properties:
    Auth:
      DefaultAuthorizer: CognitoJwt
      Authorizers:
        CognitoJwt:
          IdentitySource: "$request.header.Authorization"
          JwtConfiguration:
            issuer: https://cognito-idp.us-east-1.amazonaws.com/us-east-1_example
            audience: [orders-web-client]
    DefaultRouteSettings:
      ThrottlingRateLimit: 200
      ThrottlingBurstLimit: 400`}],
 say:`I default to API Gateway HTTP API with native JWT authorizers and route throttling for lower latency and ~70% lower cost, and switch to REST API only when I need WAF, Usage Plans, request validation, or private endpoints.`},

{id:'sqs-messaging',short:'SQS, batch, DLQ',title:`SQS: Standard vs FIFO, visibility timeout, partial batch failure, and DLQs`,
 body:[
  `Amazon SQS decouples producers from consumers and smooths spiky workloads. [[Standard queues]] offer nearly unlimited throughput with at-least-once delivery and best-effort ordering; [[FIFO queues]] guarantee strict ordering per [[MessageGroupId]] and exactly-once processing within a 5-minute deduplication window via [[MessageDeduplicationId]] (up to 3,000+ TPS with high-throughput mode). Regardless of queue type, always set the queue's [[VisibilityTimeout]] to at least 6x your consumer Lambda's timeout so a slow invocation finishes (or retries cleanly) before another worker picks up the same in-flight message.`,
  `When Lambda polls SQS in batches (up to 10 messages for FIFO, up to 10,000 for Standard), throwing an unhandled exception fails the entire batch and returns even the 9 already-succeeded messages to the queue. Always enable [[FunctionResponseTypes: [ReportBatchItemFailures]]] on the Event Source Mapping, return only the failed [[itemIdentifier]] IDs, and attach a [[Dead-Letter Queue (DLQ)]] with a sensible [[maxReceiveCount]] (e.g., 3–5) plus a CloudWatch alarm on DLQ depth.`],
 analogy:`Visibility timeout is a 'checkout in progress' sign on a work ticket; partial batch reporting lets you stamp 9 finished tickets 'done' and put only the 1 torn ticket back on the counter.`,
 codes:[
  {file:'Instead of: raising on one bad message and failing the entire batch',lang:'py',code:`def handler(event, context):
    for record in event["Records"]:
        process_order(record["body"])   # if record #7 raises, records #1-#6 return to SQS and run again`},
  {file:'Try: ReportBatchItemFailures returning only failed messageIds',lang:'py',code:`def handler(event, context):
    failures = []
    for record in event["Records"]:
        try:
            process_order(record["body"])
        except Exception:
            failures.append({"itemIdentifier": record["messageId"]})
    return {"batchItemFailures": failures}  # healthy messages are deleted; failed ones retry -> DLQ`}],
 say:`For SQS-triggered Lambdas I set visibility timeout to at least 6x Lambda timeout, enable ReportBatchItemFailures so one poison pill never replays healthy records, and wire a redrive DLQ with alarms.`},

{id:'sns-fanout',short:'SNS fan-out',title:`SNS fan-out and filter policies: one publisher, buffered subscribers`,
 body:[
  `Publishing an event to an [[Amazon SNS]] topic lets one producer notify many independent downstream consumers (billing, warehouse, email, analytics) without knowing they exist. Instead of subscribing Lambdas directly to SNS—where sudden bursts can throttle functions and failed async invokes drop after retries—the production [[SNS-to-SQS fan-out]] pattern subscribes one SQS queue per consumer service. Each consumer scales, buffers, retries, and dead-letters at its own pace.`,
  `To avoid waking up every downstream queue for irrelevant events, attach an [[SNS subscription filter policy]] (filtering on message attributes or, with [[FilterPolicyScope: MessageBody]], on JSON body fields). SNS drops non-matching messages before they enter SQS, cutting queue volume, Lambda invocations, and noisy boilerplate code.`],
 analogy:`SNS is a news wire; subscribing an SQS queue per desk with a filter policy means the sports desk only gets sports stories stacked neatly in its own inbox.`,
 codes:[
  {file:'Instead of: fan-out directly from producer code to every downstream service',lang:'py',code:`def on_order_created(order):
    sqs.send_message(QueueUrl=BILLING_Q, MessageBody=order)
    sqs.send_message(QueueUrl=WAREHOUSE_Q, MessageBody=order)  # tight coupling; partial failure leaves drift
    sqs.send_message(QueueUrl=ANALYTICS_Q, MessageBody=order)`},
  {file:'Try: publish once to SNS; filter per SQS subscriber in IaC',lang:'yaml',code:`WarehouseSubscription:
  Type: AWS::SNS::Subscription
  Properties:
    TopicArn: !Ref OrderEventsTopic
    Protocol: sqs
    Endpoint: !GetAtt WarehouseQueue.Arn
    RawMessageDelivery: true
    FilterPolicyScope: MessageAttributes
    FilterPolicy:
      eventType: ["ORDER_CONFIRMED"]`}],
 say:`I pair SNS topics with per-consumer SQS queues and subscription filter policies so producers publish once, consumers buffer independently, and irrelevant events never trigger downstream Lambdas.`},

{id:'eventbridge',short:'EventBridge bus',title:`EventBridge: content-based routing, schemas, archives, and pipes`,
 body:[
  `[[Amazon EventBridge]] is a serverless event router built for cross-service and cross-account choreography. Producers send structured JSON envelopes ([[source]], [[detail-type]], [[detail]]) to a custom event bus, and rules evaluate rich content-based patterns—prefix, numeric ranges, exists, anything-but—to route events to up to 5 targets per rule (SQS, Step Functions, Lambda, API Destinations, or another account's bus) with optional [[InputTransformer]] payload reshaping.`,
  `Unlike SNS, EventBridge supports [[Event Archives and Replay]] (re-emit historical events from a time window after fixing a consumer bug), a [[Schema Registry]] for typed event contracts, and [[EventBridge Pipes]] to connect point-to-point sources like DynamoDB Streams or SQS directly to a bus or Step Function with filtering and enrichment—no glue Lambda required. Remember EventBridge delivers at-least-once and does not guarantee strict ordering; attach a rule target [[DeadLetterConfig]] SQS queue so delivery failures after retries are never silently lost.`],
 analogy:`If SNS is a broadcast radio tower, EventBridge is a smart postal sorting hub that reads every envelope's fields, routes copies by rule, keeps an archive copy on microfilm, and sends undeliverable mail to a dead-letter box.`,
 codes:[
  {file:'Instead of: one router Lambda reading every event and switching on if/elif',lang:'py',code:`def router_handler(event, context):
    if event["type"] == "OrderConfirmed" and event["amount"] > 10000:
        lambda_client.invoke(FunctionName="FraudCheck", InvocationType="Event", Payload=...)`},
  {file:'Try: declarative EventBridge content-based rule with target DLQ',lang:'json',code:`{
  "source": ["acme.orders"],
  "detail-type": ["OrderConfirmed"],
  "detail": { "totalCents": [{ "numeric": [">=", 10000] }] }
}`}],
 say:`I use EventBridge for domain-event choreography across services and accounts because content-based rules, Pipes, schema discovery, and Archive/Replay remove glue Lambdas and make recovery auditable.`},

{id:'step-functions',short:'Step Functions',title:`Step Functions: Standard vs Express workflows, Retry/Catch, and direct SDK calls`,
 body:[
  `[[AWS Step Functions]] coordinates multi-step workflows as a declarative state machine (Amazon States Language), replacing fragile Lambda-calling-Lambda chains that double-bill idle wait time. Choose [[Standard workflows]] for long-running business processes (up to 1 year), human/webhook callbacks ([[waitForTaskToken]]), deterministic execution-name deduplication, exactly-once state steps, and visual execution history. Choose [[Express workflows]] for high-volume (100,000+ starts/sec), short-lived (max 5 minutes) streaming or API aggregation workloads billed by execution count and duration rather than per state transition (with at-least-once async semantics).`,
  `Two best practices separate clean state machines from expensive ones. First, configure [[Retry]] (with [[BackoffRate]] and [[JitterStrategy: FULL]]) for transient faults and [[Catch]] blocks to drive Saga compensation steps on business errors. Second, use [[AWS SDK direct integrations]] (e.g., [[arn:aws:states:::dynamodb:updateItem]] or [[sqs:sendMessage]]) to talk to AWS services straight from ASL without writing, securing, or cold-starting a wrapper Lambda.`],
 analogy:`Step Functions is a railway signal box: trains wait at signals for hours without burning engine fuel, switch to a relief track automatically when a line blocks, and leave a complete signal log.`,
 codes:[
  {file:'Instead of: one Lambda sleeping and calling other Lambdas synchronously',lang:'py',code:`def orchestrator(event, context):
    invoke("ReserveInventory", event)
    time.sleep(30)                     # billed idle wait; hard 15-min Lambda limit
    invoke("ChargePayment", event)     # partial failure leaves inventory permanently stuck`},
  {file:'Try: ASL task with Retry + jitter, Saga Catch, and direct DynamoDB SDK integration',lang:'json',code:`{
  "ChargePayment": {
    "Type": "Task",
    "Resource": "arn:aws:states:::lambda:invoke",
    "Retry": [{"ErrorEquals": ["TransientError"], "IntervalSeconds": 2, "MaxAttempts": 3, "BackoffRate": 2.0, "JitterStrategy": "FULL"}],
    "Catch": [{"ErrorEquals": ["PaymentDeclined"], "Next": "ReleaseInventory"}],
    "Next": "MarkOrderConfirmed"
  }
}`}],
 say:`I pick Standard Step Functions for sagas, long waits, and auditable history, Express for sub-5-minute high-throughput flows, and direct SDK integrations with Retry/Catch to eliminate glue Lambdas.`},

{id:'dynamodb-modeling',short:'DynamoDB & Streams',title:`DynamoDB single-table design, GSIs, and DynamoDB Streams`,
 body:[
  `DynamoDB guarantees single-digit-millisecond reads at virtually any scale only when you design keys around known access patterns instead of ad-hoc joins or [[Scan]] calls. In [[single-table design]], related entities share one composite primary key ([[PK]] partition key + [[SK]] sort key) to form an [[item collection]]: for example, [[PK=ORDER#123]] holds both [[SK=META]] (order header) and [[SK=ITEM#SKU1]] (line items), so one [[Query]] retrieves the whole order in a single network trip. Secondary access patterns—such as listing a customer's recent orders—project onto a [[Global Secondary Index (GSI)]] ([[GSI1PK=CUST#42]], [[GSI1SK=CREATED#2026-12-22]]) without touching the base table layout.`,
  `[[DynamoDB Streams]] captures an ordered, 24-hour log of item mutations per shard, enabling the transactional outbox pattern without dual-write race conditions. When wiring a Lambda Event Source Mapping to a Stream, always add an [[event filter]] (so irrelevant attribute updates never invoke Lambda), set [[BisectBatchOnFunctionError: true]], cap [[MaximumRetryAttempts]], and attach an [[OnFailure]] SQS destination—otherwise one poison record retries for 24 hours and stalls the entire shard.`],
 analogy:`A single-table item collection is a manila folder holding the order cover sheet and every packing slip together under one tab, while a GSI is a second filing cabinet indexed by customer name.`,
 codes:[
  {file:'Instead of: two tables + a full table Scan to fetch a customer history',lang:'py',code:`order = orders_table.get_item(Key={"orderId": oid})
items = items_table.query(KeyConditionExpression=Key("orderId").eq(oid))   # extra round trip
history = orders_table.scan(FilterExpression=Attr("customerId").eq(cid))   # O(N) full-table Scan`},
  {file:'Try: single-table PK/SK item collection + GSI query',lang:'py',code:`# 1 Query fetches order header + all line items
resp = table.query(KeyConditionExpression=Key("PK").eq(f"ORDER#{oid}"))
# 1 GSI Query fetches customer's latest 20 orders without a Scan
hist = table.query(IndexName="GSI1",
    KeyConditionExpression=Key("GSI1PK").eq(f"CUST#{cid}"),
    ScanIndexForward=False, Limit=20)`}],
 say:`I model DynamoDB around access patterns using composite PK/SK item collections and targeted GSIs to avoid Scans, and I guard Streams consumers with event filters, BisectBatchOnFunctionError, and bounded retries.`},

{id:'iam-least-privilege',short:'IAM least privilege',title:`IAM execution roles: one role per function and exact resource ARNs`,
 body:[
  `Every Lambda function assumes an [[IAM execution role]] via temporary STS credentials injected into the runtime—never embed static IAM access keys in environment variables or code. Follow strict [[least privilege]]: give each Lambda its own dedicated role (not one shared "microservice-role"), grant only the exact actions it performs (e.g., [[dynamodb:GetItem]] and [[dynamodb:Query]], never [[dynamodb:*]]), and scope [[Resource]] to concrete ARNs rather than [[*]].`,
  `Two frequent IAM traps bite teams in production. First, granting [[dynamodb:Query]] on [[arn:aws:dynamodb:...:table/Orders]] does NOT cover GSIs—you must also include [[.../table/Orders/index/*]]. Second, when tables, queues, or SSM parameters use a customer-managed KMS key, the execution role needs matching [[kms:Decrypt]] / [[kms:GenerateDataKey]] permissions scoped to that key ARN. Fetch secrets from Secrets Manager or SSM Parameter Store at runtime and cache them in memory (with TTL) instead of baking plaintext secrets into CloudFormation environment variables.`],
 analogy:`One shared wildcard role is giving every hotel employee the master skeleton key; per-function least privilege gives each staff member a keycard that opens only their assigned closet.`,
 codes:[
  {file:'Instead of: shared wildcard role with plaintext secret in env vars',lang:'json',code:`{
  "Effect": "Allow",
  "Action": ["dynamodb:*", "sqs:*", "kms:*"],
  "Resource": "*"
}`},
  {file:'Try: dedicated per-function role scoped to exact actions, table, and GSI ARNs',lang:'json',code:`{
  "Effect": "Allow",
  "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query"],
  "Resource": [
    "arn:aws:dynamodb:us-east-1:111122223333:table/Orders",
    "arn:aws:dynamodb:us-east-1:111122223333:table/Orders/index/GSI1"
  ]
}`}],
 say:`I create one IAM execution role per Lambda function in IaC with exact actions and table-plus-index ARNs, and fetch secrets at runtime with cached TTLs rather than storing plaintext credentials in environment variables.`},

{id:'idempotency-powertools',short:'Idempotency, Powertools',title:`Idempotency and Lambda Powertools: surviving at-least-once delivery`,
 body:[
  `Distributed serverless primitives—API retries, SQS Standard, EventBridge, SNS, and Lambda async retries—deliver events [[at-least-once]]. If your handler is not idempotent, a network timeout or visibility-timeout blip turns one customer click into two charges or two shipments. [[Powertools for AWS Lambda]] provides a drop-in [[@idempotent]] decorator backed by a DynamoDB persistence table: it hashes a JMESPath key expression from the event, acquires an [[INPROGRESS]] lock with a conditional write, runs the handler once, caches the [[COMPLETED]] response with TTL, and replays that cached response on any duplicate delivery.`,
  `Beyond idempotency, Lambda Powertools standardizes production observability with minimal boilerplate: [[Logger]] emits structured JSON logs automatically enriched with Lambda request ID and correlation keys; [[Metrics]] writes CloudWatch [[Embedded Metric Format (EMF)]] JSON straight to stdout (zero synchronous PutMetricData API latency or calls); [[Tracer]] adds X-Ray subsegments; and [[BatchProcessor]] integrates directly with SQS/Kinesis/DynamoDB Streams partial batch failure reporting.`],
 analogy:`An idempotency table is a bouncer's guestbook with stamps: if a guest gets pushed back outside by the crowd and walks in again with the same ticket number, the bouncer hands back their coat check instead of selling a second ticket.`,
 codes:[
  {file:'Instead of: unstructured print logs, PutMetricData calls, and no duplicate guard',lang:'py',code:`def handler(event, context):
    print("processing", event)                        # unsearchable unstructured log
    charge_card(event["orderId"], event["amount"])    # retries double-charge customer
    cw.put_metric_data(Namespace="App", MetricData=[...])  # adds network latency per invoke`},
  {file:'Try: Lambda Powertools idempotency, structured Logger, and EMF Metrics',lang:'py',code:`from aws_lambda_powertools import Logger, Metrics
from aws_lambda_powertools.utilities.idempotency import (
    DynamoDBPersistenceLayer, IdempotencyConfig, idempotent
)
logger = Logger(service="orders")
metrics = Metrics(namespace="AcmeOrders", service="orders")
store = DynamoDBPersistenceLayer(table_name="OrdersIdempotency")
cfg = IdempotencyConfig(event_key_jmespath="idempotencyKey", expires_after_seconds=3600)

@metrics.log_metrics
@idempotent(persistence_store=store, config=cfg)
def handler(event, context):
    logger.info("charging order", extra={"order_id": event["orderId"]})
    return charge_card(event["orderId"], event["amount"])`}],
 say:`Because serverless event sources deliver at-least-once, I enforce idempotency with Lambda Powertools backed by DynamoDB conditional writes and standardize structured JSON logging and zero-latency EMF metrics.`},

{id:'vpc-networking',short:'VPC & NAT pitfalls',title:`VPC networking, Hyperplane ENIs, VPC Endpoints, and NAT pitfalls`,
 body:[
  `A common misconception is that attaching a Lambda to your VPC makes it "more secure." By default, Lambda already runs inside an isolated, AWS-managed VPC with encrypted TLS access to DynamoDB, SQS, S3, and EventBridge. Only attach a Lambda to your own VPC when it must reach private VPC resources such as Amazon RDS, ElastiCache, or internal ALB endpoints. While [[Hyperplane ENIs]] eliminated the old 10-second per-invocation ENI cold start by sharing pre-allocated ENIs per subnet and security-group pair, VPC-attached Lambdas still require careful subnet sizing (avoid IP exhaustion in small /28 subnets) and [[Amazon RDS Proxy]] to pool database connections across bursts of microVMs.`,
  `The two classic VPC traps are broken egress and surprise bills. First, Lambda ENIs never receive public IPv4 addresses—putting a Lambda in a public subnet with an Internet Gateway breaks all outbound internet and AWS API calls completely. Second, routing S3 or DynamoDB calls from private subnets through a [[NAT Gateway]] incurs both hourly NAT fees and [[$0.045/GB]] data-processing charges; always attach free [[Gateway VPC Endpoints]] for S3 and DynamoDB (and [[Interface Endpoints]] for SQS/Secrets Manager when high volume justifies their hourly fee).`],
 analogy:`Putting an AWS-API-only Lambda inside a private VPC with a NAT Gateway is like locking yourself inside a gated compound and paying a toll booth every time you walk back out to the main post office.`,
 codes:[
  {file:'Instead of: VPC-attaching every Lambda or placing Lambdas in public subnets',lang:'yaml',code:`VpcConfig:
  SubnetIds: [!Ref PublicSubnetA, !Ref PublicSubnetB]  # Lambda has no public IP -> every AWS API call times out!
  SecurityGroupIds: [!Ref LambdaSg]`},
  {file:'Try: keep AWS-API Lambdas out of VPC; use private subnets + Gateway Endpoints when VPC is required',lang:'yaml',code:`DynamoDbGatewayEndpoint:
  Type: AWS::EC2::VPCEndpoint
  Properties:
    VpcId: !Ref AppVpc
    ServiceName: !Sub "com.amazonaws.\${AWS::Region}.dynamodb"
    VpcEndpointType: Gateway           # $0/hr, $0/GB data processing
    RouteTableIds: [!Ref PrivateRouteTableA, !Ref PrivateRouteTableB]`}],
 say:`I keep Lambdas outside our VPC unless they talk to private RDS or ElastiCache, and whenever a Lambda is VPC-attached I use private subnets, RDS Proxy, and free S3/DynamoDB Gateway Endpoints to avoid NAT traps.`},

{id:'iac-sam-cdk',short:'IaC: SAM & CDK',title:`Infrastructure as Code with AWS SAM and CDK: repeatable safe rollouts`,
 body:[
  `Serverless architectures stitch together dozens of small resources—functions, IAM roles, event source mappings, queues, rules, and state machines—making console click-ops impossible to reproduce or audit. [[AWS SAM]] extends CloudFormation with concise YAML transforms ([[AWS::Serverless::Function]], [[HttpApi]], [[StateMachine]]) and a local CLI ([[sam build]], [[sam local invoke]], [[sam sync]]). [[AWS CDK]] lets you define the same CloudFormation stacks in TypeScript or Python using typed L2 constructs whose [[grant*]] methods (e.g., [[table.grantReadWriteData(fn)]]) automatically generate least-privilege IAM policies.`,
  `Never point production API Gateway routes or event sources at [[$LATEST]], where a single bad upload breaks 100% of live traffic instantly. Instead, publish immutable Lambda versions behind a named [[Alias]] (such as [[live]]) and configure [[CodeDeploy]] linear or canary traffic shifting (e.g., [[Canary10Percent5Minutes]]) gated by CloudWatch error alarms so faulty deployments roll back automatically before customers notice.`],
 analogy:`Click-ops on $LATEST is rewiring a live breaker panel in the dark; SAM/CDK with alias canaries is testing one circuit on a blueprint with an automatic circuit breaker ready to flip back.`,
 codes:[
  {file:'Instead of: pointing API Gateway at $LATEST and uploading zips manually',lang:'sh',code:`aws lambda update-function-code --function-name orders-prod --zip-file fileb://app.zip
# 100% of live traffic immediately hits untested $LATEST with no automatic rollback`},
  {file:'Try: SAM/CDK immutable versions + CodeDeploy Canary10Percent5Minutes + error alarm',lang:'yaml',code:`CreateOrderFn:
  Type: AWS::Serverless::Function
  Properties:
    Handler: app.handler
    Runtime: python3.12
    Architectures: [arm64]
    AutoPublishAlias: live
    DeploymentPreference:
      Type: Canary10Percent5Minutes
      Alarms: [!Ref CreateOrderErrorAlarm]`}],
 say:`I define every serverless resource in SAM or CDK with per-function grants, deploy immutable versions behind a live alias, and shift traffic via CodeDeploy canaries backed by CloudWatch rollback alarms.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Step 1 — Initialize SDK clients outside the handler for warm reuse`,
 what:`Build the intake Lambda handler so the boto3 DynamoDB resource and Powertools Logger initialize once during the INIT phase, while request-specific state stays strictly inside the handler function. Predict which invocation logs Init Duration and whether the SDK client reconnects on invoke 2.`,
 files:[{name:`src/intake/handler.py`,lang:`py`,code:`import json
import os
import time
import boto3
from aws_lambda_powertools import Logger

# INIT phase: executed once per Firecracker microVM
logger = Logger(service="order-intake")
INIT_TS = time.monotonic()
DDB = boto3.resource("dynamodb")
ORDERS_TABLE = DDB.Table(os.environ["ORDERS_TABLE"])
INVOKE_COUNT = 0

def handler(event, context):
    global INVOKE_COUNT
    INVOKE_COUNT += 1
    order_id = event["orderId"]
    item = ORDERS_TABLE.get_item(
        Key={"PK": f"ORDER#{order_id}", "SK": "META"}
    ).get("Item")
    logger.info("order_lookup", extra={
        "order_id": order_id,
        "warm_invoke_num": INVOKE_COUNT,
        "env_age_ms": int((time.monotonic() - INIT_TS) * 1000)
    })
    return {"statusCode": 200, "body": json.dumps({"found": bool(item), "warmInvoke": INVOKE_COUNT})}`}],
 hood:`On invocation 1, Lambda starts a new Firecracker microVM, runs top-level imports and boto3 table initialization during INIT (logged as Init Duration: 284 ms), and establishes the HTTPS connection pool. On invocation 2, AWS unfreezes the same microVM, skips INIT completely, increments INVOKE_COUNT to 2, and reuses the warm TLS socket—cutting handler duration from 92 ms to 11 ms.`,
 run:{cmd:`$ sam local invoke OrderIntakeFn --event events/lookup.json  # illustrative cold vs warm CloudWatch REPORT
# Invoke 1 (Cold Start)
{"level":"INFO","service":"order-intake","message":"order_lookup","order_id":"ord-101","warm_invoke_num":1,"env_age_ms":14}
REPORT RequestId: 91a4-c01d  Duration: 92.41 ms  Billed Duration: 377 ms  Memory Size: 512 MB  Max Memory Used: 98 MB  Init Duration: 284.12 ms

# Invoke 2 (Warm Reuse on same microVM)
{"level":"INFO","service":"order-intake","message":"order_lookup","order_id":"ord-101","warm_invoke_num":2,"env_age_ms":4210}
REPORT RequestId: 91a4-wa2m  Duration: 11.18 ms  Billed Duration: 12 ms   Memory Size: 512 MB  Max Memory Used: 99 MB`}},

{title:`Step 2 — Tune memory-to-CPU scaling and configure SnapStart`,
 what:`Configure an arm64 Lambda function with right-sized memory (1,769 MB = 1 full vCPU) and SnapStart on published versions, then compare illustrative Power Tuning runs across 256 MB, 512 MB, and 1,769 MB on a CPU-heavy payload signer. Predict how duration and cost per million invocations change at 1,769 MB.`,
 files:[{name:`infra/compute.yaml`,lang:`yaml`,code:`AWSTemplateFormatVersion: '2010-09-09'
Transform: AWS::Serverless-2016-10-31
Resources:
  PricingSignerFn:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: src/pricing/
      Handler: signer.handler
      Runtime: python3.12
      Architectures: [arm64]
      MemorySize: 1769
      Timeout: 10
      AutoPublishAlias: live
      SnapStart:
        ApplyOn: PublishedVersions
      Environment:
        Variables:
          SIGNING_KEY_ALIAS: alias/acme-pricing`},
  {name:`src/pricing/signer.py`,lang:`py`,code:`import hashlib
import hmac
import json
import os
import secrets

# Refresh ephemeral nonce state after SnapStart restore if needed
def derive_signature(payload_bytes: bytes, secret_key: bytes) -> str:
    digest = payload_bytes
    for _ in range(8000):
        digest = hmac.new(secret_key, digest, hashlib.sha256).digest()
    return digest.hex()

def handler(event, context):
    key = os.environ["SIGNING_SECRET"].encode()
    body = json.dumps(event["quote"], sort_keys=True).encode()
    sig = derive_signature(body, key)
    nonce = secrets.token_hex(16)
    return {"signature": sig, "nonce": nonce}`}],
 hood:`Because Lambda allocates vCPU proportionally to RAM (1 full vCPU at 1,769 MB), raising memory from 256 MB to 1,769 MB gives ~6.9x more CPU and drops CPU-bound execution time from 1,840 ms to 275 ms—nearly identical GB-second cost while cutting p99 latency by over 1.5 seconds. SnapStart further compresses restore time from ~620 ms cold start down to ~95 ms Restore Duration on published versions.`,
 run:{cmd:`$ aws stepfunctions start-execution --state-machine-arn arn:aws:states:us-east-1:111122223333:stateMachine:powerTuningStateMachine --input '{"lambdaARN":"...:PricingSignerFn:live","powerValues":[256,512,1769],"num":50}'
# Illustrative AWS Lambda Power Tuning summary (arm64, us-east-1)
Memory (MB) | Avg Duration (ms) | Est. Cost / 1M invokes | Cold/Restore p99
------------+-------------------+------------------------+-----------------
    256 MB  |         1,842 ms  |                $6.14   |       620 ms (cold)
    512 MB  |           938 ms  |                $6.25   |       490 ms (cold)
  1,769 MB  |           275 ms  |                $6.32   |        95 ms (SnapStart restore)
Recommendation (balanced): 1769 MB — 6.7x faster for +2.9% compute cost`}},

{title:`Step 3 — Expose an API Gateway HTTP API with JWT auth and route throttling`,
 what:`Wire an API Gateway HTTP API with a native Cognito JWT authorizer and per-route throttling (50 RPS steady, 100 burst), and read verified JWT claims from the HTTP API v2 payload format inside Lambda. Predict the status codes for an expired token, a missing scope, and the 101st simultaneous burst request.`,
 files:[{name:`infra/api_gateway.yaml`,lang:`yaml`,code:`OrdersHttpApi:
  Type: AWS::Serverless::HttpApi
  Properties:
    StageName: v1
    CorsConfiguration:
      AllowOrigins: ["https://shop.acme.example"]
      AllowMethods: [POST, GET]
      AllowHeaders: [Authorization, Content-Type, Idempotency-Key]
    Auth:
      DefaultAuthorizer: CognitoJwt
      Authorizers:
        CognitoJwt:
          IdentitySource: "$request.header.Authorization"
          JwtConfiguration:
            issuer: https://cognito-idp.us-east-1.amazonaws.com/us-east-1_abc123
            audience: [acme-checkout-web]
    RouteSettings:
      "POST /orders":
        ThrottlingRateLimit: 50
        ThrottlingBurstLimit: 100`},
  {name:`src/api/create_order.py`,lang:`py`,code:`import json

def handler(event, context):
    jwt_ctx = event["requestContext"]["authorizer"]["jwt"]
    claims = jwt_ctx["claims"]
    scopes = set(jwt_ctx.get("scopes") or [])
    if "orders:write" not in scopes:
        return {"statusCode": 403, "body": json.dumps({"error": "missing orders:write scope"})}
    body = json.loads(event.get("body") or "{}")
    return {
        "statusCode": 202,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps({"customerId": claims["sub"], "skuCount": len(body.get("items", []))})
    }`}],
 hood:`HTTP API validates JWT signatures, issuer, audience, and expiration at the API Gateway edge before Lambda runs, rejecting bad or expired tokens with 401 and excess burst traffic with 429 at zero Lambda compute cost. Verified claims arrive pre-parsed under event.requestContext.authorizer.jwt, and HTTP API costs roughly 70% less per million requests than REST API.`,
 run:{cmd:`$ curl -i -X POST https://abc123.execute-api.us-east-1.amazonaws.com/v1/orders -H "Authorization: Bearer <expired>"
HTTP/2 401
{"message":"Unauthorized"}

$ curl -i -X POST https://abc123.execute-api.us-east-1.amazonaws.com/v1/orders -H "Authorization: Bearer <readonly-jwt>" -d '{"items":[{"sku":"KB-1","qty":1}]}'
HTTP/2 403
{"error":"missing orders:write scope"}

# 101st simultaneous request against ThrottlingBurstLimit=100
HTTP/2 429
{"message":"Too Many Requests"}`}},

{title:`Step 4 — Model single-table DynamoDB item collections and GSI access patterns`,
 what:`Write a single-table DynamoDB repository that stores an order header (SK=META) and line items (SK=ITEM#<sku>) under the same PK=ORDER#<id>, enforces conditional uniqueness with attribute_not_exists(PK), and queries customer order history through GSI1 without a table Scan. Predict how many Query calls fetch an order with all line items.`,
 files:[{name:`src/storage/orders_repo.py`,lang:`py`,code:`import time
import boto3
from boto3.dynamodb.conditions import Key

DDB_CLIENT = boto3.client("dynamodb")
TABLE = boto3.resource("dynamodb").Table("AcmeOrdersSingleTable")

def put_order_atomic(order_id: str, customer_id: str, items: list[dict], total_cents: int):
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    transact = [{
        "Put": {
            "TableName": TABLE.name,
            "ConditionExpression": "attribute_not_exists(PK)",
            "Item": {
                "PK": {"S": f"ORDER#{order_id}"}, "SK": {"S": "META"},
                "GSI1PK": {"S": f"CUST#{customer_id}"}, "GSI1SK": {"S": f"CREATED#{now}"},
                "status": {"S": "PENDING"}, "totalCents": {"N": str(total_cents)}
            }
        }
    }]
    for item in items:
        transact.append({
            "Put": {
                "TableName": TABLE.name,
                "Item": {
                    "PK": {"S": f"ORDER#{order_id}"}, "SK": {"S": f"ITEM#{item['sku']}"},
                    "qty": {"N": str(item["qty"])}, "unitCents": {"N": str(item["unitCents"])}
                }
            }
        })
    DDB_CLIENT.transact_write_items(TransactItems=transact)

def get_order_bundle(order_id: str) -> list[dict]:
    return TABLE.query(KeyConditionExpression=Key("PK").eq(f"ORDER#{order_id}"))["Items"]

def list_customer_orders(customer_id: str, limit: int = 20) -> list[dict]:
    return TABLE.query(
        IndexName="GSI1",
        KeyConditionExpression=Key("GSI1PK").eq(f"CUST#{customer_id}"),
        ScanIndexForward=False,
        Limit=limit
    )["Items"]`}],
 hood:`TransactWriteItems commits the order header and all line items atomically, and attribute_not_exists(PK) rejects concurrent duplicate writes with TransactionCanceledException (ConditionalCheckFailed). Because header and items share PK=ORDER#<id>, get_order_bundle fetches the entire entity graph in 1 Query (consuming ~1 RCU), while list_customer_orders reads GSI1 in descending timestamp order with zero table Scans.`,
 run:{cmd:`$ python3 -m tests.demo_single_table  # illustrative DynamoDB SDK output
TransactWriteItems(ORDER#ord-8f2a, 2 line items) -> OK (6 WCU)
TransactWriteItems(ORDER#ord-8f2a, duplicate)    -> TransactionCanceledException [ConditionalCheckFailed]
Query(PK=ORDER#ord-8f2a) -> 3 items in 1 round trip (8 ms):
  SK=META          status=PENDING totalCents=7400
  SK=ITEM#KB-MECH  qty=1 unitCents=5900
  SK=ITEM#USB-C    qty=1 unitCents=1500
Query(GSI1, GSI1PK=CUST#acct_42, Limit=20) -> 1 item in 6 ms (0 Scans)`}},

{title:`Step 5 — Guard intake with Lambda Powertools idempotency and EMF metrics`,
 what:`Wrap order creation with Powertools @idempotent backed by a DynamoDB persistence table, emit structured JSON logs with correlation IDs, and publish zero-latency CloudWatch Embedded Metric Format (EMF) counters. Predict what happens when a timed-out client retries the exact same POST with the same Idempotency-Key.`,
 files:[{name:`src/intake/idempotent_handler.py`,lang:`py`,code:`import json
import os
from aws_lambda_powertools import Logger, Metrics, Tracer
from aws_lambda_powertools.metrics import MetricUnit
from aws_lambda_powertools.utilities.idempotency import (
    DynamoDBPersistenceLayer, IdempotencyConfig, idempotent_function
)

logger = Logger(service="order-intake")
metrics = Metrics(namespace="AcmeCommerce", service="order-intake")
tracer = Tracer(service="order-intake")
persistence = DynamoDBPersistenceLayer(table_name=os.environ["IDEMPOTENCY_TABLE"])
idem_cfg = IdempotencyConfig(
    event_key_jmespath="idempotency_key",
    expires_after_seconds=3600,
    use_local_cache=True
)

@idempotent_function(data_keyword_argument="order_req", persistence_store=persistence, config=idem_cfg)
def submit_order(order_req: dict) -> dict:
    metrics.add_metric(name="OrdersAccepted", unit=MetricUnit.Count, value=1)
    logger.info("order_persisted", extra={"order_id": order_req["order_id"]})
    return {"orderId": order_req["order_id"], "status": "PENDING"}

@logger.inject_lambda_context
@tracer.capture_lambda_handler
@metrics.log_metrics
def handler(event, context):
    key = event["headers"]["idempotency-key"]
    payload = json.loads(event["body"])
    result = submit_order(order_req={"idempotency_key": key, "order_id": payload["orderId"], "items": payload["items"]})
    return {"statusCode": 202, "body": json.dumps(result)}`}],
 hood:`Powertools hashes the idempotency key and executes a conditional PutItem (status=INPROGRESS) before running submit_order, then updates the item to COMPLETED with the serialized response and a 1-hour TTL. On a retry with the same key, Powertools detects COMPLETED, bypasses submit_order completely (so OrdersAccepted is not incremented twice), and returns the original 202 JSON payload.`,
 run:{cmd:`$ python3 -m tests.demo_idempotency  # illustrative Powertools CloudWatch Logs output
# Attempt 1 (key=ord-8f2a9c)
{"level":"INFO","service":"order-intake","message":"order_persisted","order_id":"ord-8f2a"}
{"_aws":{"Timestamp":1766418200120,"CloudWatchMetrics":[{"Namespace":"AcmeCommerce","Dimensions":[["service"]],"Metrics":[{"Name":"OrdersAccepted","Unit":"Count"}]}]},"service":"order-intake","OrdersAccepted":1}
-> HTTP 202 {"orderId": "ord-8f2a", "status": "PENDING"}

# Attempt 2 (client retry after timeout, same key=ord-8f2a9c)
# submit_order skipped; cached COMPLETED result returned from DynamoDB
-> HTTP 202 {"orderId": "ord-8f2a", "status": "PENDING"}  (OrdersAccepted unchanged)`}},

{title:`Step 6 — Fan out via SNS to filtered SQS queues with safe visibility timeouts`,
 what:`Declare an SNS topic fanning out to a Warehouse SQS queue and an Analytics SQS queue, using an SNS FilterPolicy so Warehouse only receives ORDER_CONFIRMED events, plus a redrive DLQ and a visibility timeout set to 6x the consumer Lambda's 30-second timeout. Predict which queues receive an ORDER_CANCELLED message.`,
 files:[{name:`infra/fanout.yaml`,lang:`yaml`,code:`Resources:
  OrderEventsTopic:
    Type: AWS::SNS::Topic
    Properties:
      TopicName: acme-order-events

  WarehouseDLQ:
    Type: AWS::SQS::Queue
    Properties:
      MessageRetentionPeriod: 1209600

  WarehouseQueue:
    Type: AWS::SQS::Queue
    Properties:
      VisibilityTimeout: 180            # 6x consumer Lambda timeout (30s)
      RedrivePolicy:
        deadLetterTargetArn: !GetAtt WarehouseDLQ.Arn
        maxReceiveCount: 3

  WarehouseSubscription:
    Type: AWS::SNS::Subscription
    Properties:
      TopicArn: !Ref OrderEventsTopic
      Protocol: sqs
      Endpoint: !GetAtt WarehouseQueue.Arn
      RawMessageDelivery: true
      FilterPolicyScope: MessageAttributes
      FilterPolicy:
        eventType: ["ORDER_CONFIRMED"]`}],
 hood:`Publishing once to SNS decouples producers from subscribers while each SQS queue buffers bursts independently. Because WarehouseSubscription filters on eventType=ORDER_CONFIRMED, SNS drops ORDER_CANCELLED before it ever enters WarehouseQueue—avoiding wasted SQS requests and Lambda invocations—while VisibilityTimeout: 180 gives a 30-second consumer ample headroom before redelivery.`,
 run:{cmd:`$ aws sns publish --topic-arn arn:aws:sns:us-east-1:111122223333:acme-order-events \
  --message '{"orderId":"ord-9b1c"}' \
  --message-attributes 'eventType={DataType=String,StringValue=ORDER_CANCELLED}'
{"MessageId": "a18c44e9-2c01-4d77-92f1-8b421190c312"}

$ aws sqs get-queue-attributes --queue-url https://sqs.us-east-1.amazonaws.com/111122223333/WarehouseQueue --attribute-names ApproximateNumberOfMessages
{"Attributes": {"ApproximateNumberOfMessages": "0"}}   # filtered out by SNS FilterPolicy

$ aws sqs get-queue-attributes --queue-url https://sqs.us-east-1.amazonaws.com/111122223333/AnalyticsQueue --attribute-names ApproximateNumberOfMessages
{"Attributes": {"ApproximateNumberOfMessages": "1"}}   # unfiltered analytics consumer received it`}},

{title:`Step 7 — Handle SQS partial batch failures with Powertools BatchProcessor`,
 what:`Configure the Lambda SQS Event Source Mapping with ReportBatchItemFailures and process batches using Powertools BatchProcessor so a single malformed message fails in isolation while healthy messages in the same batch are deleted from SQS. Predict what happens to the 9 healthy messages when record #7 fails.`,
 files:[{name:`src/fulfillment/worker.py`,lang:`py`,code:`import json
from aws_lambda_powertools import Logger
from aws_lambda_powertools.utilities.batch import (
    BatchProcessor, EventType, process_partial_response
)
from aws_lambda_powertools.utilities.data_classes.sqs_batch_event import SQSRecord

logger = Logger(service="warehouse-worker")
processor = BatchProcessor(event_type=EventType.SQS)

def record_handler(record: SQSRecord):
    payload = json.loads(record.body)
    if "sku" not in payload or payload["qty"] <= 0:
        raise ValueError(f"invalid fulfillment record: {record.message_id}")
    logger.info("reserved_warehouse_pick", extra={"order_id": payload["orderId"], "sku": payload["sku"]})

def handler(event, context):
    return process_partial_response(
        event=event,
        record_handler=record_handler,
        processor=processor,
        context=context
    )`},
  {name:`infra/worker_esm.yaml`,lang:`yaml`,code:`WarehouseWorkerFn:
  Type: AWS::Serverless::Function
  Properties:
    Handler: worker.handler
    Runtime: python3.12
    Timeout: 30
    Events:
      WarehouseQueueEvent:
        Type: SQS
        Properties:
          Queue: !GetAtt WarehouseQueue.Arn
          BatchSize: 10
          MaximumBatchingWindowInSeconds: 5
          FunctionResponseTypes:
            - ReportBatchItemFailures
          ScalingConfig:
            MaximumConcurrency: 25`}],
 hood:`BatchProcessor catches exceptions per record, lets the remaining 9 valid orders finish, and returns {"batchItemFailures": [{"itemIdentifier": "msg-07"}]}. The Lambda SQS poller immediately deletes the 9 succeeded messages and leaves only msg-07 to reappear after the visibility timeout until maxReceiveCount=3 moves it to WarehouseDLQ. ScalingConfig.MaximumConcurrency caps downstream pressure on warehouse databases.`,
 run:{cmd:`$ sam local invoke WarehouseWorkerFn --event events/sqs_batch_10.json  # illustrative output
{"level":"INFO","service":"warehouse-worker","message":"reserved_warehouse_pick","order_id":"ord-01","sku":"KB-1"}
... (9 healthy messages processed and acknowledged) ...
{"level":"ERROR","service":"warehouse-worker","message":"Failed processing record","message_id":"msg-07","error":"invalid fulfillment record: msg-07"}

# Lambda return payload to SQS Event Source Mapping:
{"batchItemFailures": [{"itemIdentifier": "msg-07"}]}
# Result: 9 messages deleted from SQS; only msg-07 retries (maxReceiveCount=3 -> WarehouseDLQ)`}},

{title:`Step 8 — Route domain events with EventBridge custom bus, rules, and Archive/Replay`,
 what:`Publish structured OrderConfirmed events to a custom EventBridge bus, route high-value orders via content-based numeric rules to an SQS target with a DLQ, and enable a 30-day Event Archive for replay after bug fixes. Predict how many rule invocations fire for an OrderRefunded event.`,
 files:[{name:`infra/eventbridge.yaml`,lang:`yaml`,code:`Resources:
  CommerceBus:
    Type: AWS::Events::EventBus
    Properties:
      Name: acme-commerce-bus

  CommerceArchive:
    Type: AWS::Events::Archive
    Properties:
      ArchiveName: acme-commerce-30d
      SourceArn: !GetAtt CommerceBus.Arn
      RetentionDays: 30

  HighValueOrderRule:
    Type: AWS::Events::Rule
    Properties:
      EventBusName: !Ref CommerceBus
      EventPattern:
        source: ["acme.orders"]
        detail-type: ["OrderConfirmed"]
        detail:
          totalCents: [{ numeric: [">=", 50000] }]
      Targets:
        - Id: FraudReviewQueueTarget
          Arn: !GetAtt FraudReviewQueue.Arn
          DeadLetterConfig:
            Arn: !GetAtt EventBridgeTargetDLQ.Arn
          RetryPolicy:
            MaximumRetryAttempts: 4
            MaximumEventAgeInSeconds: 3600`},
  {name:`src/events/publish_event.py`,lang:`py`,code:`import json
import boto3

EVENTS = boto3.client("events")

def emit_order_event(detail_type: str, order_id: str, total_cents: int) -> dict:
    resp = EVENTS.put_events(Entries=[{
        "EventBusName": "acme-commerce-bus",
        "Source": "acme.orders",
        "DetailType": detail_type,
        "Detail": json.dumps({"orderId": order_id, "totalCents": total_cents})
    }])
    if resp["FailedEntryCount"] > 0:
        raise RuntimeError(f"EventBridge PutEvents failed: {resp['Entries']}")
    return resp`}],
 hood:`EventBridge evaluates rule patterns natively on the JSON envelope, so OrderRefunded triggers zero invocations of HighValueOrderRule without spinning up a filter Lambda. Checking FailedEntryCount on PutEvents is mandatory because PutEvents returns HTTP 200 even when individual entries fail; meanwhile CommerceArchive stores every bus event for 30 days so you can start a targeted replay after fixing a downstream consumer.`,
 run:{cmd:`$ aws events put-events --entries '[{"EventBusName":"acme-commerce-bus","Source":"acme.orders","DetailType":"OrderConfirmed","Detail":"{\"orderId\":\"ord-77\",\"totalCents\":85000}"}]'
{"FailedEntryCount": 0, "Entries": [{"EventId": "44d21f0b-910e-4bc2-a132-99e0131e4091"}]}

$ aws events start-replay --replay-name fix-fraud-parser-20261222 \
  --event-source-arn arn:aws:events:us-east-1:111122223333:archive/acme-commerce-30d \
  --event-start-time 2026-12-21T00:00:00Z --event-end-time 2026-12-22T00:00:00Z \
  --destination '{"Arn":"arn:aws:events:us-east-1:111122223333:event-bus/acme-commerce-bus","FilterArns":["arn:aws:events:us-east-1:111122223333:rule/acme-commerce-bus/HighValueOrderRule"]}'
{"ReplayArn": "arn:aws:events:us-east-1:111122223333:replay/fix-fraud-parser-20261222", "State": "STARTING"}`}},

{title:`Step 9 — Orchestrate fulfillment with Step Functions Standard, Retry/Catch, and direct DynamoDB SDK`,
 what:`Author an Amazon States Language (ASL) Standard state machine that reserves inventory, captures payment with exponential backoff and full jitter, runs a Catch compensation step on PaymentDeclined, and updates DynamoDB directly without a glue Lambda. Predict how many times each state runs when ChargePayment declines.`,
 files:[{name:`statemachines/fulfillment.asl.json`,lang:`json`,code:`{
  "Comment": "Order fulfillment saga with retry, compensation, and direct DynamoDB update",
  "StartAt": "ReserveInventory",
  "States": {
    "ReserveInventory": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": {
        "FunctionName": "\${ReserveInventoryFnArn}",
        "Payload.$": "$"
      },
      "ResultPath": "$.reservation",
      "Retry": [{"ErrorEquals": ["States.TaskFailed"], "IntervalSeconds": 2, "MaxAttempts": 3, "BackoffRate": 2.0, "JitterStrategy": "FULL"}],
      "Next": "ChargePayment"
    },
    "ChargePayment": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": {
        "FunctionName": "\${ChargePaymentFnArn}",
        "Payload.$": "$"
      },
      "ResultPath": "$.payment",
      "Retry": [{"ErrorEquals": ["GatewayTimeout"], "IntervalSeconds": 2, "MaxAttempts": 2, "BackoffRate": 2.0, "JitterStrategy": "FULL"}],
      "Catch": [{"ErrorEquals": ["PaymentDeclined"], "ResultPath": "$.error", "Next": "ReleaseInventory"}],
      "Next": "MarkOrderConfirmed"
    },
    "ReleaseInventory": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": {"FunctionName": "\${ReleaseInventoryFnArn}", "Payload.$": "$"},
      "Next": "MarkOrderFailed"
    },
    "MarkOrderConfirmed": {
      "Type": "Task",
      "Resource": "arn:aws:states:::dynamodb:updateItem",
      "Parameters": {
        "TableName": "\${OrdersTableName}",
        "Key": {"PK": {"S.$": "States.Format('ORDER#{}', $.orderId)"}, "SK": {"S": "META"}},
        "UpdateExpression": "SET #s = :confirmed",
        "ExpressionAttributeNames": {"#s": "status"},
        "ExpressionAttributeValues": {":confirmed": {"S": "CONFIRMED"}}
      },
      "End": true
    },
    "MarkOrderFailed": {
      "Type": "Task",
      "Resource": "arn:aws:states:::dynamodb:updateItem",
      "Parameters": {
        "TableName": "\${OrdersTableName}",
        "Key": {"PK": {"S.$": "States.Format('ORDER#{}', $.orderId)"}, "SK": {"S": "META"}},
        "UpdateExpression": "SET #s = :failed",
        "ExpressionAttributeNames": {"#s": "status"},
        "ExpressionAttributeValues": {":failed": {"S": "PAYMENT_FAILED"}}
      },
      "End": true
    }
  }
}`}],
 hood:`When ChargePayment raises PaymentDeclined, it does not match the GatewayTimeout Retry rule, so Step Functions immediately triggers the Catch block and runs ReleaseInventory followed by MarkOrderFailed. MarkOrderConfirmed and MarkOrderFailed call DynamoDB UpdateItem directly via the AWS SDK integration—zero glue Lambdas to write, secure, or warm up—and passing a deterministic execution name like order-8f2a prevents duplicate sagas.`,
 run:{cmd:`$ aws stepfunctions start-execution --state-machine-arn arn:aws:states:us-east-1:111122223333:stateMachine:OrderFulfillment \
  --name order-8f2a --input '{"orderId":"8f2a","totalCents":7400}'
{"executionArn": "arn:aws:states:us-east-1:111122223333:execution:OrderFulfillment:order-8f2a", "startDate": "2026-12-22T15:30:01Z"}

# Illustrative execution event trace when card declines:
#  1. TaskStateEntered   ReserveInventory
#  2. TaskSucceeded      ReserveInventory  (reservationId=res-441)
#  3. TaskStateEntered   ChargePayment
#  4. TaskFailed         ChargePayment     (Error: PaymentDeclined)
#  5. TaskStateEntered   ReleaseInventory  (Catch compensation)
#  6. TaskSucceeded      ReleaseInventory
#  7. TaskStateEntered   MarkOrderFailed   (direct dynamodb:updateItem)
#  8. ExecutionSucceeded (final DynamoDB status = PAYMENT_FAILED)`}},

{title:`Step 10 — Ship with AWS CDK: scoped IAM grants, Gateway VPC Endpoint, and canary alias`,
 what:`Assemble the stack in TypeScript CDK using L2 constructs: attach a free DynamoDB Gateway VPC Endpoint so VPC-bound Lambdas never pay NAT Gateway data charges, use table.grantReadWriteData(fn) for automatic least-privilege IAM (table + GSI ARNs), and wire a CodeDeploy Canary10Percent5Minutes deployment with an error rollback alarm. Predict why the Gateway Endpoint beats a NAT Gateway.`,
 files:[{name:`infra/serverless_stack.ts`,lang:`java`,code:`import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as codedeploy from 'aws-cdk-lib/aws-codedeploy';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';

export class ServerlessOrdersStack extends cdk.Stack {
  constructor(scope: cdk.App, id: string, props?: cdk.StackProps) {
    super(scope, id, props);
    const vpc = new ec2.Vpc(this, 'AppVpc', { maxAzs: 2, natGateways: 1 });
    vpc.addGatewayEndpoint('DynamoDbEndpoint', {
      service: ec2.GatewayVpcEndpointAwsService.DYNAMODB,
    });
    const table = new dynamodb.Table(this, 'OrdersTable', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
    });
    const fn = new lambda.Function(this, 'OrderIntakeFn', {
      runtime: lambda.Runtime.PYTHON_3_12,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 1024,
      handler: 'handler.handler',
      code: lambda.Code.fromAsset('src/intake'),
    });
    table.grantReadWriteData(fn);
    const alias = new lambda.Alias(this, 'LiveAlias', {
      aliasName: 'live',
      version: fn.currentVersion,
    });
    const errAlarm = new cloudwatch.Alarm(this, 'IntakeErrors', {
      metric: alias.metricErrors({ period: cdk.Duration.minutes(1) }),
      threshold: 1,
      evaluationPeriods: 1,
    });
    new codedeploy.LambdaDeploymentGroup(this, 'CanaryDeploy', {
      alias,
      deploymentConfig: codedeploy.LambdaDeploymentConfig.CANARY_10PERCENT_5MINUTES,
      alarms: [errAlarm],
    });
  }
}`}],
 hood:`Keeping OrderIntakeFn outside the VPC eliminates NAT dependency for AWS API calls, while adding a DynamoDB Gateway VPC Endpoint ensures any VPC-bound service (like an RDS-connected worker) talks to DynamoDB over the private AWS backbone at $0/hr and $0/GB. CDK's table.grantReadWriteData generates an exact per-function IAM policy covering both the table ARN and table/index/* ARNs, and LambdaDeploymentGroup shifts 10% traffic for 5 minutes with automatic rollback if IntakeErrors alarms.`,
 run:{cmd:`$ cdk diff ServerlessOrdersStack  # illustrative CDK diff output
IAM Statement Changes
┌───┬──────────────────────────┬────────┬──────────────────────────────┬──────────────────────────┐
│   │ Resource                 │ Effect │ Action                       │ Principal                │
├───┼──────────────────────────┼────────┼──────────────────────────────┼──────────────────────────┤
│ + │ \${OrdersTable.Arn}       │ Allow  │ dynamodb:BatchGetItem        │ AWS:\${OrderIntakeFnRole}  │
│   │ \${OrdersTable.Arn}/index/* │      │ dynamodb:GetItem, PutItem,   │                          │
│   │                          │        │ Query, UpdateItem, DeleteItem│                          │
└───┴──────────────────────────┴────────┴──────────────────────────────┴──────────────────────────┘
Resources
[+] AWS::EC2::VPCEndpoint DynamoDbEndpoint (Gateway — $0/hr, $0/GB)
[+] AWS::Lambda::Alias LiveAlias (version: v14)
[+] AWS::CodeDeploy::DeploymentGroup CanaryDeploy (Canary10Percent5Minutes, auto-rollback: IntakeErrors)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'awsserverless-q-01',short:`Lambda reuse`,q:`Where should you instantiate a boto3 DynamoDB client in an AWS Lambda function, and why?`,
 opts:["At module scope outside the handler so warm microVMs reuse TCP/TLS connections","Inside the handler function so every invocation starts with a completely fresh SDK session","Inside a background daemon thread spawned on each request to keep the container alive","Inside an S3 bucket JSON file downloaded at runtime so IAM credentials rotate per call"],ans:0,
 exp:`Top-level module code runs once during the INIT phase. Reusing the boto3 client across warm invocations avoids repeated SDK initialization and TLS handshakes.`},

{id:'awsserverless-q-02',short:`Memory and vCPU`,q:`A CPU-bound Python Lambda runs in 1,600 ms at 256 MB. What happens when you raise memory to 1,769 MB?`,
 opts:["Duration stays at 1,600 ms because Lambda assigns every function the same fixed vCPU core","Duration drops sharply as vCPU scales linearly with RAM, keeping cost roughly flat","Memory above 1,024 MB is ignored by Python because of the Global Interpreter Lock","AWS automatically enables Provisioned Concurrency once memory exceeds 1,536 MB"],ans:1,
 exp:`Lambda allocates vCPU strictly proportional to configured memory, reaching 1 full vCPU at 1,769 MB. Faster CPU-bound execution offsets the higher per-ms rate, often keeping cost flat or lower.`},

{id:'awsserverless-q-03',short:`SnapStart caveat`,q:`When enabling Lambda SnapStart on a published Java or Python version, what must you watch out for during INIT?`,
 opts:["SnapStart disables CloudWatch Logs unless you attach an explicit VPC Interface Endpoint","SnapStart requires attaching your Lambda to at least two public VPC subnets first","Values generated during INIT (random seeds, IDs, tokens) are shared across clones","SnapStart works automatically on the mutable $LATEST qualifier without publishing versions"],ans:2,
 exp:`Because SnapStart snapshots memory at the end of INIT and restores identical microVMs from it, uniqueness (random seeds, UUIDs, short-lived connections/tokens) must be refreshed after restore or inside the handler.`},

{id:'awsserverless-q-04',short:`HTTP vs REST API`,q:`Your public API requires attaching AWS WAF and issuing per-partner Usage Plans with API keys. Which API Gateway type must you choose?`,
 opts:["API Gateway HTTP API, because HTTP API supports every REST API feature at lower cost","Lambda Function URLs, because they include built-in AWS WAF and Usage Plan throttling","API Gateway WebSocket API, because persistent connections support API key quotas","API Gateway REST API, which supports AWS WAF and per-partner Usage Plans"],ans:3,
 exp:`HTTP API is ~70% cheaper and lower-latency for JWT-secured APIs, but AWS WAF attachment, Usage Plans/API keys, request validation, and Private APIs require REST API.`},

{id:'awsserverless-q-05',short:`Gateway throttling`,q:`An API Gateway HTTP API route has ThrottlingRateLimit=100 and ThrottlingBurstLimit=200. What happens when 250 requests arrive simultaneously?`,
 opts:["200 pass to Lambda and 50 immediately receive 429 Too Many Requests at the gateway","All 250 invoke Lambda concurrently and Lambda bills the excess 50 as throttled calls","API Gateway holds the extra 50 requests in an internal SQS buffer for up to 60 seconds","All 250 requests fail with 503 Service Unavailable because the burst bucket overflowed"],ans:0,
 exp:`API Gateway's token bucket admits requests up to the burst limit (200) and rejects excess requests with 429 at the edge before Lambda is invoked or billed.`},

{id:'awsserverless-q-06',short:`SQS visibility`,q:`Your SQS-triggered Lambda has a 30-second timeout. What is the AWS-recommended minimum VisibilityTimeout on the SQS queue?`,
 opts:["30 seconds, matching the Lambda timeout so retries start the instant a function ends","At least 180 seconds (6x Lambda timeout) so invokes finish before redelivery","5 seconds, so the SQS Event Source Mapping can poll aggressively under spiky traffic","0 seconds, because Lambda automatically locks SQS messages until the handler returns"],ans:1,
 exp:`Setting VisibilityTimeout to at least 6x the Lambda timeout (plus max batching window considerations) prevents another worker from receiving an in-flight message while the first invocation or internal poller retry is still active.`},

{id:'awsserverless-q-07',short:`SQS FIFO keys`,q:`In an Amazon SQS FIFO queue, how do you get parallel processing across different customers while preserving strict order per customer?`,
 opts:["Create a separate SQS FIFO queue for every customer account in your application","Set BatchSize to 1 on the Lambda Event Source Mapping so messages never interleave","Set MessageGroupId to customerId for per-customer ordering in parallel","Use a Standard queue with MessageDeduplicationId set to an incrementing timestamp"],ans:2,
 exp:`FIFO queues guarantee strict FIFO order within each MessageGroupId while allowing independent MessageGroupIds to be processed concurrently by multiple Lambda environments.`},

{id:'awsserverless-q-08',short:`Partial batch fail`,q:`A Lambda processes a batch of 10 SQS messages; message #4 throws an error while the other 9 succeed. How do you avoid reprocessing the 9 healthy messages?`,
 opts:["Catch and ignore all exceptions in the handler so the SQS poller deletes every message","Lower the SQS VisibilityTimeout to 1 second so the batch refreshes immediately","Disable the queue's Dead-Letter Queue so failed messages do not trigger redeliveries","Enable ReportBatchItemFailures and return only message #4 in batchItemFailures"],ans:3,
 exp:`With ReportBatchItemFailures enabled on the Event Source Mapping, Lambda deletes the 9 succeeded messages and returns only message #4 to the queue to retry until maxReceiveCount moves it to the DLQ.`},

{id:'awsserverless-q-09',short:`SNS fan-out`,q:`Why is SNS-to-SQS fan-out preferred over subscribing multiple Lambdas directly to an SNS topic for critical order workflows?`,
 opts:["Each consumer gets its own SQS buffer, concurrency cap, retry window, and DLQ","SNS cannot invoke more than one Lambda function per topic without an SQS intermediary","SQS automatically deduplicates all Standard queue messages for 14 days at no extra cost","Direct SNS-to-Lambda invocations are billed as synchronous API Gateway requests"],ans:0,
 exp:`Adding an SQS queue per consumer lets each downstream service absorb traffic bursts at its own pace, control concurrency, and preserve failed messages safely in its own DLQ.`},

{id:'awsserverless-q-10',short:`SNS filtering`,q:`An SNS topic broadcasts 5 event types, but the Billing SQS consumer only cares about ORDER_PAID. How do you stop irrelevant events from waking up the Billing Lambda?`,
 opts:["Discard non-ORDER_PAID messages on line 1 of the Billing Lambda handler function","Attach an SNS FilterPolicy for ORDER_PAID on the Billing subscription","Switch the Billing Lambda to Provisioned Concurrency so empty checks finish faster","Set RawMessageDelivery to false so SQS automatically drops mismatched JSON envelopes"],ans:1,
 exp:`An SNS FilterPolicy evaluates message attributes (or message body) inside SNS and drops non-matching events before they reach SQS or invoke Lambda, cutting both cost and noise.`},

{id:'awsserverless-q-11',short:`EventBridge replay`,q:`A bug in a downstream analytics consumer dropped fields for 6 hours yesterday. You fixed the consumer and want to re-ingest yesterday's domain events from EventBridge. What feature enables this?`,
 opts:["Querying CloudWatch Logs Insights and piping log lines directly back into the event bus","Enabling ReportBatchItemFailures on the EventBridge rule to rewind the last 24 hours","Starting an EventBridge Replay from a previously configured Event Archive for that window","Calling PutEvents with a past Time stamp to instruct EventBridge to synthesize old events"],ans:2,
 exp:`EventBridge Archives retain matching events on a bus for a configured retention period, allowing you to replay a specific time window to a bus or targeted rules after deploying a fix.`},

{id:'awsserverless-q-12',short:`Standard vs Express`,q:`An order fulfillment workflow must pause up to 48 hours waiting for a warehouse webhook callback and retain a 90-day visual execution audit trail. Which Step Functions type fits?`,
 opts:["Express workflow (asynchronous), because it handles the highest start rate per second","Express workflow (synchronous), because it returns the final output over HTTP directly","A single Lambda with an exponential sleep loop, because Lambda supports 48-hour runs","Standard workflow: runs up to 1 year with waitForTaskToken and history"],ans:3,
 exp:`Express workflows cap at 5 minutes and do not support waitForTaskToken callbacks or built-in console execution history; Standard workflows run up to 1 year with full audit history and callback tokens.`},

{id:'awsserverless-q-13',short:`Direct SDK steps`,q:`A Step Functions state only needs to update one status attribute in DynamoDB. What is the cleanest, lowest-cost way to implement that state?`,
 opts:["Use a direct AWS SDK integration (arn:aws:states:::dynamodb:updateItem) with no Lambda","Invoke a dedicated 128 MB Python Lambda that calls boto3.client('dynamodb').update_item","Publish an SNS notification to an SQS queue that triggers a Lambda to update the table","Run an Express sub-workflow inside a Docker container on ECS to perform the DynamoDB write"],ans:0,
 exp:`Step Functions direct AWS SDK integrations call DynamoDB, SQS, EventBridge, and 200+ AWS APIs straight from ASL—eliminating Lambda maintenance, cold starts, and invocation billing.`},

{id:'awsserverless-q-14',short:`Single-table keys`,q:`In a single-table DynamoDB schema, how do you fetch an Order header and all its Line Items in a single Query call?`,
 opts:["Store Orders and Line Items in two tables and issue a SQL JOIN via PartiQL over HTTP","Share PK=ORDER#<id> across both entity types and differentiate them with SK prefixes","Put the Order ID in a non-key attribute and run a Scan with a FilterExpression","Create a separate Global Secondary Index for every individual order ID in the table"],ans:1,
 exp:`Co-locating related items under the same partition key (PK=ORDER#<id>) with sort-key prefixes (SK=META, SK=ITEM#<sku>) forms an item collection readable in a single fast Query.`},

{id:'awsserverless-q-15',short:`Streams poison`,q:`One malformed item in a DynamoDB Stream shard causes a Lambda consumer to throw an error on every retry, halting progress on that shard for hours. Which Event Source Mapping settings prevent this?`,
 opts:["Raise the Lambda memory to 10,240 MB so malformed records parse without timing out","Switch the DynamoDB table billing mode from On-Demand to Provisioned Capacity","Enable BisectBatchOnFunctionError, cap retries, and set an OnFailure target","Increase the Stream shard retention period from 24 hours to 7 days in the table settings"],ans:2,
 exp:`By default a DynamoDB Stream ESM retries a failing batch until records expire (24h). Bisecting isolates the bad record, capping retries stops infinite loops, and OnFailure sends metadata to SQS/SNS.`},

{id:'awsserverless-q-16',short:`IAM GSI pitfall`,q:`Your Lambda has dynamodb:Query allowed on arn:aws:dynamodb:us-east-1:111122223333:table/Orders, yet querying GSI1 fails with AccessDeniedException. Why?`,
 opts:["Global Secondary Indexes require dynamodb:Scan permission instead of dynamodb:Query","DynamoDB indexes can only be queried from Lambdas attached to a private VPC subnet","IAM denies all index queries unless the Lambda role also includes dynamodb:CreateTable","IAM also needs .../table/Orders/index/* in Resource to query a GSI"],ans:3,
 exp:`In AWS IAM, a table ARN does not cover its secondary indexes. You must include both arn:aws:dynamodb:...:table/Orders and .../table/Orders/index/* (or the exact index name).`},

{id:'awsserverless-q-17',short:`Powertools EMF`,q:`Why does Powertools for AWS Lambda emit custom metrics using CloudWatch Embedded Metric Format (EMF) JSON to stdout instead of calling cloudwatch:PutMetricData?`,
 opts:["EMF logs asynchronously with zero extra network latency or PutMetricData API overhead","PutMetricData is blocked inside Lambda execution roles for security compliance reasons","EMF metrics are stored permanently in S3 at zero CloudWatch ingestion or metric cost","PutMetricData can only publish system metrics like Duration and never custom business counts"],ans:0,
 exp:`CloudWatch Logs automatically extracts EMF-formatted JSON lines into custom metrics asynchronously, keeping synchronous API calls out of your Lambda's hot path.`},

{id:'awsserverless-q-18',short:`VPC public subnet`,q:`A team attaches a Lambda to two public VPC subnets that have a route to an Internet Gateway, and every call to DynamoDB and Stripe times out. What went wrong?`,
 opts:["Internet Gateways block TLS port 443 traffic originating from Python 3.12 runtimes","Lambda ENIs never receive public IPv4 addresses, so public subnets have no outbound route","DynamoDB can only be accessed from Lambdas running in the default AWS-managed VPC","Hyperplane ENIs require at least three Availability Zones before routing outbound packets"],ans:1,
 exp:`An Internet Gateway requires a public IP on the ENI, which AWS Lambda never assigns. VPC-attached Lambdas belong in private subnets routing through a NAT Gateway and/or VPC Endpoints.`},

{id:'awsserverless-q-19',short:`NAT vs Endpoint`,q:`A VPC-attached Lambda reads 20 TB/month from DynamoDB and S3 through a NAT Gateway. What is the lowest-cost fix to eliminate the NAT data-processing bill?`,
 opts:["Upgrade the NAT Gateway to a larger instance type with higher burst bandwidth","Move the Lambda into a public subnet so traffic bypasses the NAT Gateway entirely","Attach free S3 and DynamoDB Gateway Endpoints to the private route tables","Enable API Gateway response caching in front of every DynamoDB Query call"],ans:2,
 exp:`Gateway VPC Endpoints for S3 and DynamoDB cost $0/hour and $0/GB, routing traffic directly over the private AWS network instead of paying $0.045/GB through a NAT Gateway.`},

{id:'awsserverless-q-20',short:`Safe IaC rollouts`,q:`Why should production API Gateway integrations and event sources target a Lambda Alias (e.g., live) instead of $LATEST?`,
 opts:["$LATEST cannot execute inside a VPC or assume an IAM execution role in production","$LATEST is limited to 128 MB of memory and 3 seconds of execution timeout by AWS","Publishing an Alias automatically waives all cold-start INIT billing across every runtime","Aliases pin immutable versions and enable canary shifts with alarm rollback"],ans:3,
 exp:`Targeting $LATEST sends 100% of live traffic to every code upload immediately. Versioned aliases let SAM/CDK shift traffic gradually (e.g., Canary10Percent5Minutes) and roll back automatically on CloudWatch alarms.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'awsserverless-d-01',title:`Customer B saw Customer A's line items in their checkout response`,
 symptom:`GET /v1/orders/quote as customer_A -> 200 {"items": ["KB-MECH"]}
GET /v1/orders/quote as customer_B (2 seconds later, same container) -> 200 {"items": ["KB-MECH", "MOUSE-1"]}
Only reproduces under steady traffic when Lambda environments are warm; unit tests pass.`,
 file:`quote_handler.py`,lang:`py`,code:`CART_ITEMS = []                                     # look here: mutated at module scope

def handler(event, context):
    for item in event["items"]:
        CART_ITEMS.append(item)
    return {"items": CART_ITEMS}`,
 opts:["Warm Lambda microVMs reuse module globals, leaking state across callers","API Gateway HTTP API cached Customer A's POST body and returned it to Customer B","DynamoDB eventual consistency returned Customer A's uncommitted partition key","Two concurrent requests ran on two Python threads inside the same microVM"],ans:0,
 exp:`Lambda freezes and reuses the same execution environment across warm invocations. Keep only immutable or stateless objects (like SDK clients) at module scope, and allocate request state locally inside handler().`},

{id:'awsserverless-d-02',title:`Checkout signer times out under load even though RAM usage is only 74 MB`,
 symptom:`REPORT RequestId: 7c22-a10f  Duration: 3000.41 ms  Billed Duration: 3000 ms  Memory Size: 128 MB  Max Memory Used: 74 MB
Task timed out after 3.00 seconds
No external network calls are made; the function only runs HMAC/JSON signing.`,
 file:`template.yaml`,lang:`yaml`,code:`SignerFn:
  Type: AWS::Serverless::Function
  Properties:
    Runtime: python3.12
    MemorySize: 128              # look here: ~0.07 vCPU for CPU-heavy crypto
    Timeout: 3`,
 opts:["Python 3.12 requires at least 512 MB of RAM before the hashlib module can initialize","128 MB allocates a tiny fraction of a vCPU, starving CPU-bound work","Timeout must be set above 30 seconds because API Gateway holds requests for 29 seconds","Max Memory Used of 74 MB means the Lambda hit its /tmp ephemeral storage quota"],ans:1,
 exp:`In Lambda, CPU power scales linearly with MemorySize (1 full vCPU at 1,769 MB). Raising memory speeds up CPU-bound tasks dramatically—often at nearly the same total GB-second cost.`},

{id:'awsserverless-d-03',title:`Every slow SQS order is processed twice at the exact same time`,
 symptom:`14:00:00Z [worker-1] start order=ord-551 (takes 42 seconds to call carrier API)
14:00:30Z [worker-2] start order=ord-551 (duplicate invocation while worker-1 still running!)
CloudWatch SQS ApproximateNumberOfMessagesNotVisible spikes alongside duplicate carrier labels.`,
 file:`queue_and_worker.yaml`,lang:`yaml`,code:`ShippingQueue:
  Type: AWS::SQS::Queue
  Properties:
    VisibilityTimeout: 30        # look here: shorter than worker timeout (60s)
ShippingWorkerFn:
  Type: AWS::Serverless::Function
  Properties:
    Timeout: 60`,
 opts:["SQS Standard queues always deliver every single message to two workers simultaneously","The Lambda concurrency limit forced AWS to split the 60-second invoke into two 30s halves","VisibilityTimeout (30s) expires before the 60s worker finishes, causing replays","Dead-Letter Queue redrive moved the in-flight message back into the main queue at 30 seconds"],ans:2,
 exp:`Because VisibilityTimeout (30s) is smaller than Lambda Timeout (60s), SQS makes the message visible again at t=30s while worker-1 is still running. Set VisibilityTimeout to at least 6x Lambda timeout (360s here) and enforce idempotency.`},

{id:'awsserverless-d-04',title:`One broken JSON message caused 9 valid orders to be charged four times`,
 symptom:`Batch of 10 SQS messages: msg-1..msg-9 charged Stripe successfully; msg-10 raised JSONDecodeError.
Lambda exited with error; all 10 messages reappeared in SQS and re-ran 3 more times before hitting DLQ.
Stripe shows 4 charges each for msg-1 through msg-9.`,
 file:`billing_worker.py`,lang:`py`,code:`def handler(event, context):
    for rec in event["Records"]:
        data = json.loads(rec["body"])  # look here: uncaught exception fails whole batch
        charge_stripe(data["orderId"], data["cents"])
    return {"ok": True}`,
 opts:["Stripe webhooks re-sent the SQS messages whenever a JSONDecodeError appeared in logs","SQS FIFO queues forbid batches larger than 1 message when calling external HTTP APIs","Lambda automatically retries the entire handler 10 times before deleting any SQS message","Without ReportBatchItemFailures, raising fails the whole batch and replays healthy items"],ans:3,
 exp:`When an SQS Lambda raises an exception, SQS treats all 10 messages as failed. Enable ReportBatchItemFailures, catch per-record errors to return only failed messageIds, and make charge_stripe idempotent.`},

{id:'awsserverless-d-05',title:`DynamoDB Stream consumer fell 14 hours behind on one shard`,
 symptom:`CloudWatch IteratorAge on shardId-000004 climbed steadily from 200 ms to 50,400,000 ms (14 hours).
Logs repeat the exact same KeyError on sequenceNumber 4961002831 every few seconds.
Other shards remain healthy at < 300 ms IteratorAge.`,
 file:`stream_esm.yaml`,lang:`yaml`,code:`OrdersStreamMapping:
  Type: AWS::Lambda::EventSourceMapping
  Properties:
    EventSourceArn: !GetAtt OrdersTable.StreamArn
    FunctionName: !Ref ProjectionFn
    BatchSize: 100               # look here: default retries=infinite, no bisect, no OnFailure`,
 opts:["Default infinite Stream retries stall the shard on one poison record","DynamoDB Streams throttled read capacity on shard 4 because BatchSize exceeded 10 records","The Lambda execution role lost dynamodb:GetRecords permission exclusively on shard 4","EventBridge Archive paused the DynamoDB Stream automatically after the first KeyError"],ans:0,
 exp:`DynamoDB Streams are strictly ordered per shard, and the default ESM retries failing batches until the record expires after 24 hours. Enable BisectBatchOnFunctionError, set a bounded MaximumRetryAttempts, and add an OnFailure SQS destination.`},

{id:'awsserverless-d-06',title:`VPC-attached Lambda times out reaching DynamoDB after "security hardening"`,
 symptom:`Task timed out after 10.00 seconds
botocore.exceptions.ConnectTimeoutError: Connect timeout on endpoint URL: "https://dynamodb.us-east-1.amazonaws.com/"
Started immediately after security team attached the function to PrivateSubnetA/B with no NAT or endpoints.`,
 file:`network.yaml`,lang:`yaml`,code:`ReportFn:
  Type: AWS::Serverless::Function
  Properties:
    VpcConfig:
      SubnetIds: [!Ref PrivateSubnetA, !Ref PrivateSubnetB]  # look here: isolated subnet, no route to DynamoDB
      SecurityGroupIds: [!Ref LambdaSg]`,
 opts:["DynamoDB blocks all requests originating from private RFC 1918 IP address ranges","Private VPC subnets have no route to DynamoDB without a Gateway Endpoint or NAT","Hyperplane ENIs require enabling SnapStart before they can resolve public AWS DNS names","The Lambda needs at least 1,769 MB of memory to open a TLS socket inside a customer VPC"],ans:1,
 exp:`Once attached to a VPC, Lambda loses default internet/AWS-API egress. If it does not need private VPC resources, detach it from the VPC; if it does, attach a free DynamoDB Gateway VPC Endpoint to the private route tables.`},

{id:'awsserverless-d-07',title:`API returns 504 Gateway Timeout, yet the order still appears in DynamoDB 15 seconds later`,
 symptom:`POST /v1/orders -> HTTP/2 504 {"message": "Endpoint request timed out"} at 29.0 s
CloudWatch Lambda REPORT -> Duration: 43,210 ms  Status: Success (order committed!)
Client saw 504, retried the POST, and triggered a duplicate fulfillment run.`,
 file:`api_and_fn.yaml`,lang:`yaml`,code:`SubmitOrderFn:
  Type: AWS::Serverless::Function
  Properties:
    Timeout: 60                  # look here: exceeds API Gateway's 29s hard integration limit
    Events:
      CreateOrder:
        Type: HttpApi
        Properties: { Path: /orders, Method: POST }`,
 opts:["HTTP API timed out because Python boto3 defaults to a 29-second DynamoDB write timeout","Lambda froze the container at 29 seconds and resumed executing it only after the retry","API Gateway timed out at 29s while Lambda kept running to completion","CloudWatch Logs delayed flushing the HTTP 200 response past the client read timeout"],ans:2,
 exp:`API Gateway's HTTP API enforces a hard 29-second integration timeout, but aborting the HTTP response does not stop the Lambda execution. Keep synchronous API Lambdas well under 29s (return 202 and hand slow work to SQS/Step Functions) and enforce idempotency.`},

{id:'awsserverless-d-08',title:`Step Functions fulfillment workflow abruptly fails at 5 minutes with no visual history`,
 symptom:`Execution failed: Express workflow exceeded maximum duration of 300 seconds while waiting for warehouse confirmation.
Engineers opened the AWS Console to inspect which state ran last, but no execution history graph exists.`,
 file:`workflow.yaml`,lang:`yaml`,code:`FulfillmentStateMachine:
  Type: AWS::Serverless::StateMachine
  Properties:
    Type: EXPRESS                # look here: 5-minute hard cap and no built-in visual history
    DefinitionUri: statemachines/fulfillment.asl.json`,
 opts:["Express workflows cannot invoke Lambda functions that take longer than 10 seconds","Step Functions deleted the execution history because DynamoDB Streams were disabled","The state machine lacked a Catch block for States.Timeout on the StartAt state","Express workflows cap at 5 minutes with no console history; use Standard"],ans:3,
 exp:`Express workflows are designed for short (< 5 min), high-throughput flows and log only to CloudWatch when enabled. Switch to a Standard workflow for waits up to 1 year, waitForTaskToken callbacks, and full execution history.`},

{id:'awsserverless-d-09',title:`Base-table GetItem succeeds, but GSI1 Query throws AccessDeniedException`,
 symptom:`table.get_item(Key={"PK": "ORDER#9", "SK": "META"}) -> 200 OK
table.query(IndexName="GSI1", KeyConditionExpression=...) ->
ClientError: User arn:aws:sts::111122223333:assumed-role/OrdersRole/fn is not authorized to perform: dynamodb:Query on resource: arn:aws:dynamodb:us-east-1:111122223333:table/Orders/index/GSI1`,
 file:`iam_policy.json`,lang:`json`,code:`{
  "Effect": "Allow",
  "Action": ["dynamodb:GetItem", "dynamodb:Query"],
  "Resource": "arn:aws:dynamodb:us-east-1:111122223333:table/Orders"
  // look here: table ARN alone does not grant access to /index/GSI1
}`,
 opts:["IAM requires .../table/Orders/index/* (or the GSI ARN) in Resource to query a GSI","DynamoDB GSIs require the dynamodb:Scan action even when you call the Query API","Querying a Global Secondary Index requires switching the table to Provisioned Capacity","STS assumed roles cannot read secondary indexes unless KMS Decrypt is granted on *"],ans:0,
 exp:`In IAM, permissions granted on a DynamoDB table ARN do not automatically extend to its Global or Local Secondary Indexes. Add arn:aws:dynamodb:...:table/Orders/index/* (or use CDK's table.grantReadData).`},

{id:'awsserverless-d-10',title:`After enabling SnapStart, dozens of orders receive the exact same correlation UUID`,
 symptom:`Order 1041 correlationId=c9a1e04b-7f2a-4c91-9b11-0021aa8901ef
Order 1042 correlationId=c9a1e04b-7f2a-4c91-9b11-0021aa8901ef (different microVM!)
Order 1043 correlationId=c9a1e04b-7f2a-4c91-9b11-0021aa8901ef
Started immediately after enabling SnapStart: PublishedVersions.`,
 file:`order_handler.py`,lang:`py`,code:`import uuid

DEFAULT_CORRELATION_ID = str(uuid.uuid4())   # look here: computed once during INIT before snapshot

def handler(event, context):
    return {"orderId": event["orderId"], "correlationId": DEFAULT_CORRELATION_ID}`,
 opts:["SnapStart disables the Python uuid module inside Firecracker microVMs for speed","Values generated during INIT are frozen into the snapshot and cloned to every microVM","API Gateway deduplicated the UUID header across all requests hitting the live alias","uuid.uuid4() hashes the Lambda function ARN, so every invocation returns the same string"],ans:1,
 exp:`SnapStart captures memory state at the end of INIT and restores every new execution environment from that identical snapshot. Generate per-request IDs inside handler() and re-seed any pre-initialized random or token state in restore hooks.`}
];
