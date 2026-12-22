/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'runnable',short:'Runnable & LCEL',title:`The Runnable interface and LCEL composition`,
 body:[
  `Every modern LangChain component—prompts, chat models, output parsers, retrievers, and custom functions—implements the [[Runnable]] protocol. That single interface exposes [[invoke]] for one input, [[batch]] for concurrent lists, [[stream]] for incremental chunks, and async twins [[ainvoke]], [[abatch]], and [[astream]]. Because every block shares the same contract, you compose pipelines with the pipe operator [[|]] (creating a [[RunnableSequence]]) rather than writing ad-hoc glue functions.`,
  `For branching and fan-out, [[RunnableParallel]] runs multiple runnables concurrently on the same input and merges their outputs into a dict, while [[RunnablePassthrough]] forwards the original input unchanged (or attaches extra keys via [[assign]]). Everything composed in LCEL automatically inherits streaming, batching, async execution, retries, fallbacks, and [[RunnableConfig]] callback propagation.`],
 analogy:`Like Unix pipes where every command speaks stdin/stdout, except each stage also supports async execution, token streaming, and structured tracing out of the box.`,
 codes:[
  {file:'Instead of: legacy LLMChain and manual glue',lang:'py',code:`from langchain.chains import LLMChain  # deprecated legacy wrapper
chain = LLMChain(llm=llm, prompt=prompt)
text = chain.run(topic="LCEL")         # no native streaming or clean parallel fan-out`},
  {file:'Try: LCEL composition with Runnable primitives',lang:'py',code:`from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableParallel, RunnablePassthrough

chain = (
    RunnableParallel(context=retriever | format_docs, question=RunnablePassthrough())
    | prompt | model | StrOutputParser()
)
for chunk in chain.stream("How does batch concurrency work?"):
    print(chunk, end="", flush=True)`}],
 say:`Every LangChain building block implements Runnable—invoke, batch, stream, and async twins—so piping them with LCEL gives uniform streaming, concurrency, and tracing without boilerplate.`},

{id:'messages',short:'ChatModels, messages',title:`ChatModels and typed message roles`,
 body:[
  `Modern LangChain centers on [[BaseChatModel]] (often instantiated via provider packages like [[ChatOpenAI]] or the provider-agnostic [[init_chat_model]]) rather than legacy text-in/text-out completion LLMs. A chat model takes a list of typed messages and returns an [[AIMessage]] carrying text [[content]], structured [[tool_calls]], normalized [[usage_metadata]] (input, output, and total tokens), and provider [[response_metadata]].`,
  `Four core message roles carry distinct semantics: [[SystemMessage]] sets behavior and policy, [[HumanMessage]] holds user input, [[AIMessage]] records assistant replies or tool requests, and [[ToolMessage]] returns tool execution results linked by [[tool_call_id]]. Keeping roles explicit prevents prompt confusion and lets the same message list run cleanly across OpenAI, Anthropic, and Gemini models.`],
 analogy:`Like a courtroom transcript where every line is labeled Judge, Witness, Counsel, or Exhibit—flattening it into one unsigned paragraph loses who had authority to say what.`,
 codes:[
  {file:'Instead of: string concatenation into a raw prompt',lang:'py',code:`raw = f"System: Be concise.\\nUser: {user_input}\\nTool: {order_json}"
reply = model.invoke(raw)   # blurs system policy, user text, and tool outputs`},
  {file:'Try: typed message objects with explicit roles',lang:'py',code:`from langchain_core.messages import HumanMessage, SystemMessage

msgs = [
    SystemMessage(content="Answer using only verified policy facts."),
    HumanMessage(content=user_input),
]
ai_msg = model.invoke(msgs)
print(ai_msg.content, ai_msg.usage_metadata)`}],
 say:`I always pass typed System, Human, AI, and Tool messages to ChatModels instead of concatenated strings, and inspect usage_metadata and tool_calls on the returned AIMessage.`},

{id:'prompts',short:'PromptTemplates',title:`ChatPromptTemplate and MessagesPlaceholder`,
 body:[
  `[[ChatPromptTemplate.from_messages]] turns a reusable role blueprint into a [[Runnable]] that maps an input dict to a typed [[ChatPromptValue]]. Variables like [[{question}]] are substituted safely at runtime without letting user content escape into extra system messages. Because single braces denote template variables, any literal JSON example inside a prompt must double its braces to [[{{]] and [[}}]] or formatting raises a [[KeyError]].`,
  `When a prompt needs a variable-length list of prior turns or scratchpad tool calls, insert [[MessagesPlaceholder("history", optional=True)]]. Unlike a string variable, a placeholder splices an arbitrary list of [[BaseMessage]] objects directly into the message sequence while preserving their roles. Use [[prompt.partial(company="Acme")]] to bind static values once at startup.`],
 analogy:`Like a parameterized SQL query with a dedicated slot for an array of rows: placeholders keep structure fixed while safely injecting dynamic inputs and message lists.`,
 codes:[
  {file:'Instead of: f-strings and unescaped JSON examples',lang:'py',code:`# Fails with KeyError on {"priority": ...} and cannot inject typed history messages
prompt = ChatPromptTemplate.from_messages([
    ("system", 'Return JSON like {"priority": "high"}.'),
    ("human", f"History: {history_str}\\nQuestion: {{question}}"),
])`},
  {file:'Try: escaped literal braces plus MessagesPlaceholder',lang:'py',code:`from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder

prompt = ChatPromptTemplate.from_messages([
    ("system", 'Return JSON like {{"priority": "high"}} for {tenant}.'),
    MessagesPlaceholder(variable_name="history", optional=True),
    ("human", "{question}"),
]).partial(tenant="Acme")` }],
 say:`I use ChatPromptTemplate with MessagesPlaceholder for typed history injection, partial() for fixed context, and double braces for any literal JSON examples.`},

{id:'structured',short:'Structured outputs',title:`Structured outputs with Pydantic and JSON Schema`,
 body:[
  `Calling [[model.with_structured_output(Schema)]] wraps a [[ChatModel]] so the provider enforces a Pydantic [[BaseModel]], TypedDict, or JSON Schema via native structured outputs or tool calling and parses the response into a validated Python object. Field descriptions on [[Field(description=...)]] are sent directly in the schema, guiding the model far more reliably than prose formatting rules.`,
  `In production, pass [[include_raw=True]] so the runnable returns a dict with [[raw]] (the underlying [[AIMessage]] with token counts and latency metadata), [[parsed]] (the validated model instance, or [[None]] on failure), and [[parsing_error]]. That lets you log exact token usage, handle validation failures gracefully, or trigger a repair fallback without losing observability.`],
 analogy:`Like a typed protobuf contract on an RPC boundary instead of asking the remote service to "please format your reply nicely" and scraping it with regex.`,
 codes:[
  {file:'Instead of: scraping markdown fences out of prose',lang:'py',code:`import json, re
raw = model.invoke("Extract priority and summary as JSON: " + ticket).content
match = re.search(r"\\{.*\\}", raw, re.S)
data = json.loads(match.group(0))  # crashes on preambles, extra braces, or bad enums`},
  {file:'Try: schema-enforced output with raw telemetry',lang:'py',code:`from typing import Literal
from pydantic import BaseModel, Field

class TicketTriage(BaseModel):
    priority: Literal["low", "medium", "high"] = Field(description="Urgency tier")
    summary: str = Field(description="One-sentence summary")

structured = model.with_structured_output(TicketTriage, include_raw=True)
out = structured.invoke(ticket)   # {"raw": AIMessage, "parsed": TicketTriage, "parsing_error": None}`}],
 say:`I replace regex JSON parsing with model.with_structured_output(PydanticModel, include_raw=True) so I get schema validation, clean error handling, and raw token metadata.`},

{id:'tools',short:'Tool calling',title:`Tool calling: @tool, bind_tools, and the ToolMessage loop`,
 body:[
  `The [[@tool]] decorator turns a Python function into a [[BaseTool]] runnable whose JSON schema is inferred from its function name, type annotations, docstring, and optional Pydantic [[args_schema]]. Passing those tools to [[model.bind_tools(tools)]] sends their schemas alongside the prompt so the model can choose when to call them—including multiple parallel tool calls in a single turn.`,
  `A critical mental model: [[bind_tools]] only declares tools to the model; it never executes them. When the model wants live data, it returns an [[AIMessage]] with empty or brief [[content]] and a populated [[tool_calls]] list. Your runtime must validate arguments, run each tool, append a [[ToolMessage(content=..., tool_call_id=tc["id"])]] for every single call ID, and invoke the model again to produce the final answer.`],
 analogy:`Like a surgeon requesting an instrument from a nurse: the model names the tool and parameters, your runtime verifies and hands back the result tagged with the exact request ID.`,
 codes:[
  {file:'Instead of: rendering content without executing tool_calls',lang:'py',code:`llm_with_tools = model.bind_tools([lookup_order])
ai_msg = llm_with_tools.invoke("Where is order #482?")
return ai_msg.content   # empty string! tool_calls were never executed`},
  {file:'Try: explicit tool execution and ToolMessage pairing',lang:'py',code:`from langchain_core.messages import ToolMessage
from langchain_core.tools import tool

@tool
def lookup_order(order_id: str) -> str:
    """Look up current shipping status for an order ID."""
    return f'{{"order_id": "{order_id}", "status": "in_transit"}}'

ai_msg = model.bind_tools([lookup_order]).invoke(messages)
messages.append(ai_msg)
for tc in ai_msg.tool_calls:
    result = lookup_order.invoke(tc["args"])
    messages.append(ToolMessage(content=str(result), tool_call_id=tc["id"]))
final = model.invoke(messages)`}],
 say:`bind_tools only sends schemas to the model; my code executes each entry in ai_msg.tool_calls and appends a matching ToolMessage with tool_call_id before calling the model again.`},

{id:'ingestion',short:'Loaders, splitters',title:`Document loaders, text splitters, and metadata hygiene`,
 body:[
  `RAG pipelines start by converting PDFs, Markdown, HTML, or API records into [[Document(page_content=..., metadata=...)]] objects. Raw documents are usually too long and topically mixed for dense retrieval, so you segment them with a splitter like [[RecursiveCharacterTextSplitter]] (or structure-aware splitters like [[MarkdownHeaderTextSplitter]]). Recursive splitting tries paragraph breaks, then newlines, then spaces so sentences stay intact, while [[chunk_overlap]] preserves continuity across boundaries.`,
  `Good metadata is just as important as chunk size. Always stamp every chunk with immutable identifiers—such as [[tenant_id]], [[doc_id]], [[source]], [[section]], and [[updated_at]]—before embedding. That metadata powers strict access-control filtering at query time, accurate citations in answers, and targeted re-indexing when a source document changes.`],
 analogy:`Like slicing a reference manual into index cards: you cut along section headings rather than mid-word, and you stamp the book title, page, and owner on every card.`,
 codes:[
  {file:'Instead of: fixed-character slicing with no metadata',lang:'py',code:`chunks = [raw_text[i:i + 1000] for i in range(0, len(raw_text), 1000)]
docs = [Document(page_content=c) for c in chunks]  # cuts mid-word, no tenant or source`},
  {file:'Try: recursive splitting that preserves source and tenant metadata',lang:'py',code:`from langchain_text_splitters import RecursiveCharacterTextSplitter

splitter = RecursiveCharacterTextSplitter(
    chunk_size=800, chunk_overlap=120, add_start_index=True
)
chunks = splitter.split_documents(raw_docs)  # inherits metadata from each parent Document
for idx, doc in enumerate(chunks):
    doc.metadata.update({"chunk_id": f"{doc.metadata['doc_id']}#{idx}"})`}],
 say:`I use structure-aware or RecursiveCharacterTextSplitter with overlap to keep sentences intact, and stamp tenant_id, doc_id, and source on every chunk for filtering and citations.`},

{id:'retrieval',short:'VectorStores, retrievers',title:`VectorStores, Retrievers, and tenant-safe filtering`,
 body:[
  `A [[VectorStore]] embeds [[Document]] chunks and indexes their vectors alongside metadata. Calling [[store.as_retriever(...)]] exposes the store as a standard [[Runnable[str, list[Document]]]], so it pipes directly into LCEL chains. Beyond plain top-k [[similarity]] search, [[search_type="mmr"]] (Maximal Marginal Relevance) fetches a wider candidate pool ([[fetch_k]]) and selects [[k]] chunks that balance relevance with diversity so near-duplicate paragraphs do not waste context.`,
  `In multi-tenant systems, always enforce authorization via retriever metadata pre-filtering (e.g., [[filter={"tenant_id": tenant_id}]]) rather than asking the LLM in a prompt to ignore other customers' data. You can inject per-request filters dynamically using [[configurable_fields]] or a small request-scoped retriever factory.`],
 analogy:`Like asking a librarian with badge access to pull five distinct articles only from your company's locked cabinet, instead of dumping every cabinet on the table and hoping nobody reads the wrong folder.`,
 codes:[
  {file:'Instead of: unfiltered similarity search across all tenants',lang:'py',code:`# Leaks other tenants' docs and returns near-duplicate chunks
retriever = vectorstore.as_retriever(search_kwargs={"k": 6})`},
  {file:'Try: tenant-filtered MMR retriever with diversity',lang:'py',code:`def make_retriever(tenant_id: str):
    return vectorstore.as_retriever(
        search_type="mmr",
        search_kwargs={
            "k": 4,
            "fetch_k": 16,
            "filter": {"tenant_id": tenant_id},
        },
    )`}],
 say:`Retrievers are Runnables that plug straight into LCEL; I use metadata pre-filtering for hard tenant isolation and MMR when duplicate chunks crowd out useful context.`},

{id:'memory',short:'Memory & migration',title:`Conversation memory patterns and migrating legacy chains`,
 body:[
  `Legacy LangChain classes like [[LLMChain]], [[RetrievalQA]], [[ConversationChain]], and [[ConversationBufferMemory]] are deprecated because they hide mutable state inside class instances and obscure prompt construction. Sharing one chain holding [[ConversationBufferMemory]] across FastAPI requests causes catastrophic cross-user history leaks, and unbounded buffers eventually blow past the model's context window.`,
  `Modern applications keep chains stateless: load history per authenticated [[thread_id]] or [[session_id]], trim it to a strict token budget with [[trim_messages]] (preserving the [[SystemMessage]] and starting cleanly on a [[HumanMessage]]), and pass it into a [[MessagesPlaceholder]]. For simple linear chats, [[RunnableWithMessageHistory]] works; for production multi-turn apps, agents, or resumable workflows, migrate to **LangGraph** with a durable checkpointer ([[PostgresSaver]] / [[SqliteSaver]]).`],
 analogy:`Like moving from a single whiteboard shared by every customer walking into a bank to a locked case folder fetched by account ID and summarized to fit the desk.`,
 codes:[
  {file:'Instead of: global mutable ConversationBufferMemory',lang:'py',code:`from langchain.chains import ConversationChain
from langchain.memory import ConversationBufferMemory

# Dangerous singleton: every caller writes into the same in-memory buffer!
bot = ConversationChain(llm=llm, memory=ConversationBufferMemory())`},
  {file:'Try: stateless LCEL with token-trimmed history (or LangGraph checkpointer)',lang:'py',code:`from langchain_core.messages import trim_messages

trimmer = trim_messages(
    max_tokens=1500,
    strategy="last",
    token_counter=model,
    include_system=True,
    start_on="human",
)
# Pass per-session messages via MessagesPlaceholder, or persist via LangGraph thread_id`}],
 say:`I never attach legacy ConversationBufferMemory to a shared chain; I load history by thread_id, trim to a token budget with trim_messages, and use LangGraph checkpointers for durable state.`},

{id:'streaming',short:'Streaming & async',title:`Streaming tokens, astream_events, and batch concurrency`,
 body:[
  `LLM latency feels much faster when tokens stream as they generate. LCEL chains stream automatically through [[stream]] and [[astream]] as long as every component yields incrementally—a synchronous [[RunnableLambda]] that calls [[model.invoke()]] or consumes an entire string before returning breaks streaming and buffers the whole answer until the end.`,
  `For real-world UIs that need both intermediate status updates ("Searching runbooks...", "Calling billing API...") and final tokens, use [[astream_events(payload, version="v2")]]. It emits structured lifecycle events ([[on_retriever_end]], [[on_tool_start]], [[on_chat_model_stream]]) across nested runnables. For offline jobs, prefer [[batch]] or [[abatch]] with [[config={"max_concurrency": 5}]] instead of sequential loops or unbounded async gather.`],
 analogy:`Like a live kitchen ticker plus a conveyer belt: guests see "prepping order" right away and receive courses as soon as each plate is ready instead of waiting for the entire banquet.`,
 codes:[
  {file:'Instead of: blocking invoke inside a lambda and unbounded batch',lang:'py',code:`# Breaks token streaming by calling invoke() eagerly
bad_step = RunnableLambda(lambda x: model.invoke(x).content)
# Fires 500 concurrent HTTP requests at once -> instant 429 storm
results = chain.batch(five_hundred_tickets)`},
  {file:'Try: streaming-safe LCEL, astream_events v2, and bounded concurrency',lang:'py',code:`async for ev in chain.astream_events({"question": q}, version="v2"):
    if ev["event"] == "on_retriever_end":
        emit_sources(ev["data"]["output"])
    elif ev["event"] == "on_chat_model_stream":
        emit_token(ev["data"]["chunk"].content)

results = await chain.abatch(tickets, config={"max_concurrency": 8})`}],
 say:`To preserve streaming I keep LCEL steps streaming-native, use astream_events v2 to surface retrieval and tool milestones, and always cap batch/abatch with max_concurrency.`},

{id:'resilience',short:'Fallbacks, retries',title:`Retries, fallbacks, and rate limiting`,
 body:[
  `LLM APIs fail in predictable ways: transient 429 rate limits, 502/503 gateway blips, timeouts, or regional provider outages. LangChain builds resilience directly onto any [[Runnable]]: [[with_retry(stop_after_attempt=3, wait_exponential_jitter=True)]] handles short transient errors with jittered backoff, while [[with_fallbacks([backup_model])]] routes to a secondary model or provider when the primary still raises.`,
  `Two production rules prevent surprises. First, attach [[with_fallbacks]] at the narrowest useful boundary (usually the [[ChatModel]] or structured-output runnable) and never swallow exceptions inside a wrapper before the fallback sees them. Second, pace outbound traffic with [[InMemoryRateLimiter]] (or a shared Redis limiter across replicas) alongside [[max_concurrency]] so backfills do not starve live traffic.`],
 analogy:`Like an electrical panel with a surge suppressor (rate limiter), an automatic recloser for brief blips (jittered retry), and a backup generator (fallback model) when the grid goes down.`,
 codes:[
  {file:'Instead of: bare model call or swallowing errors before fallback',lang:'py',code:`def safe_call(x):
    try: return primary.invoke(x)
    except Exception: return "error"     # swallows exception -> fallback never fires!
broken = RunnableLambda(safe_call).with_fallbacks([backup])`},
  {file:'Try: rate-limited primary with bounded retry and clean fallback',lang:'py',code:`from langchain_core.rate_limiters import InMemoryRateLimiter

limiter = InMemoryRateLimiter(requests_per_second=4, max_bucket_size=8)
primary = ChatOpenAI(model="gpt-4o-mini", rate_limiter=limiter, timeout=20, max_retries=0)
backup = ChatAnthropic(model="claude-3-5-haiku-latest", timeout=20)

resilient_model = primary.with_retry(
    stop_after_attempt=3, wait_exponential_jitter=True
).with_fallbacks([backup])`}],
 say:`I layer rate limiting, bounded jittered retries, and model-level with_fallbacks—making sure no wrapper swallows exceptions before the fallback can trigger.`},

{id:'observability',short:'Callbacks, LangSmith',title:`Callbacks, RunnableConfig, and LangSmith tracing & evals`,
 body:[
  `Debugging LLM pipelines from plain HTTP logs is blind guesswork because a single request fans out across retrievers, prompts, tools, and multiple model turns. LangChain's callback system ([[BaseCallbackHandler]]) hooks into [[on_llm_start]], [[on_llm_end]], [[on_retriever_end]], and [[on_tool_error]]. Setting [[LANGSMITH_TRACING=true]] attaches LangSmith automatically, recording full nested span trees, prompts, token counts, costs, and latencies.`,
  `Pass per-request [[config={"callbacks": [...], "tags": [...], "metadata": {...}, "run_name": "..."}]] at invocation time—LCEL propagates it automatically. Inside any custom [[RunnableLambda]] that invokes another runnable, accept [[config: RunnableConfig]] as a second parameter and forward it; otherwise child spans detach into orphan traces. Finally, export real production failure traces into LangSmith datasets and run automated evaluators on every prompt or retriever change.`],
 analogy:`Like distributed OpenTelemetry tracing paired with a golden regression test suite: traces show which microservice misbehaved, and eval datasets verify your fix did not break yesterday's wins.`,
 codes:[
  {file:'Instead of: dropping RunnableConfig inside custom lambdas',lang:'py',code:`# Inner call loses parent trace ID, tags, and custom callbacks!
def custom_step(x):
    return sub_chain.invoke(x)

pipe = prompt | RunnableLambda(custom_step)`},
  {file:'Try: propagating RunnableConfig with tags and metadata',lang:'py',code:`from langchain_core.runnables import RunnableConfig, RunnableLambda

def custom_step(x, config: RunnableConfig):
    return sub_chain.invoke(x, config=config)   # preserves nested trace tree

result = (prompt | RunnableLambda(custom_step)).invoke(
    {"question": q},
    config={"run_name": "ticket_triage", "tags": ["prod"], "metadata": {"tenant_id": "acme"}},
)`}],
 say:`I propagate RunnableConfig through every custom runnable so LangSmith captures the full span tree, and promote real production edge cases into automated evaluation datasets.`},

{id:'architecture',short:'LangChain vs SDK',title:`Knowing when to use LangChain vs LangGraph vs plain SDK`,
 body:[
  `Good AI architecture avoids both under-engineering and unnecessary framework layers. Use the **plain provider SDK** (e.g., [[openai]], [[anthropic]], [[google-genai]]) when you have a single model call, minimal glue, no provider-switching requirement, and want zero abstraction overhead or access to a brand-new beta API the day it launches.`,
  `Choose **LangChain (LCEL + integrations)** when you want provider-portable [[ChatModel]]s, standardized [[with_structured_output]], rich document loaders/splitters/retrievers, uniform streaming/fallbacks, and LangSmith observability across linear or DAG pipelines. Step up to **LangGraph** as soon as your system needs cycles (multi-step tool loops with retry limits), durable checkpointed conversation memory, parallel worker subgraphs, or human-in-the-loop interrupts.`],
 analogy:`Plain SDK is a hand wrench, LangChain LCEL is a modular assembly line, and LangGraph is a programmable state machine—use the simplest one that honestly fits the control flow.`,
 codes:[
  {file:'Instead of: forcing cyclic agents into LCEL or wrapping one trivial call',lang:'py',code:`# Over-engineered for a single one-off summary, or under-powered for human-in-the-loop loops
# Legacy AgentExecutor hides loop state and cannot pause/resume across HTTP requests`},
  {file:'Try: matching abstraction layer to control-flow needs',lang:'log',code:`Single call, one vendor, zero RAG     -> Plain provider SDK (openai / anthropic / google-genai)
Linear / DAG RAG, swappable models    -> LangChain (ChatModel + LCEL + Retrievers + Structured Output)
Cycles, durable threads, HITL pauses  -> LangGraph (StateGraph + Checkpointer + LangChain models/tools)`}],
 say:`I use plain SDKs for simple single calls, LangChain LCEL for portable RAG and structured DAG pipelines, and LangGraph whenever I need cycles, durable memory, or human-in-the-loop state.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Compose your first LCEL chain and run bounded batching`,
 what:`Build a reusable ticket-summary pipeline using ChatPromptTemplate, a ChatModel, and StrOutputParser piped with |. Run a single invoke() call, then process four tickets concurrently with batch() capped at max_concurrency=2.`,
 files:[{name:`step01_lcel.py`,lang:`py`,code:`from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI

prompt = ChatPromptTemplate.from_messages([
    ("system", "Summarize the support ticket in one crisp engineering sentence."),
    ("human", "Ticket #{ticket_id}: {body}"),
])
model = ChatOpenAI(model="gpt-4o-mini", temperature=0)
chain = prompt | model | StrOutputParser()

single = chain.invoke({"ticket_id": 101, "body": "Webhook retries return 502 after deploy."})
print("invoke ->", single)

tickets = [
    {"ticket_id": 102, "body": "SSO login loops back to /login after SAML callback."},
    {"ticket_id": 103, "body": "CSV export times out above 50k rows."},
    {"ticket_id": 104, "body": "Invoice PDF shows USD instead of EUR."},
    {"ticket_id": 105, "body": "API key rotation revoked active webhook secret."},
]
summaries = chain.batch(tickets, config={"max_concurrency": 2})
for item, text in zip(tickets, summaries):
    print(f"batch #{item['ticket_id']} -> {text}")`}],
 hood:`The | operator constructs a RunnableSequence where ChatPromptTemplate outputs a ChatPromptValue, ChatOpenAI returns an AIMessage, and StrOutputParser extracts AIMessage.content. Calling batch() executes the sequence across a worker pool capped at 2 concurrent requests while preserving input order in the returned list.`,
 run:{cmd:`$ python step01_lcel.py
invoke -> Webhook delivery retries are failing with HTTP 502 errors following the latest deployment.
batch #102 -> Users encounter a redirect loop to /login after completing the SAML SSO callback.
batch #103 -> CSV exports time out when datasets exceed 50,000 rows.
batch #104 -> Generated invoice PDFs display USD currency instead of EUR.
batch #105 -> Rotating an API key inadvertently invalidated the active webhook signing secret.`}},

{title:`Extract validated Pydantic triage records with raw token metadata`,
 what:`Replace brittle JSON regex scraping with model.with_structured_output(TicketTriage, include_raw=True). Inspect the validated Pydantic object alongside token usage and parsing_error.`,
 files:[{name:`step02_structured.py`,lang:`py`,code:`from typing import Literal
from pydantic import BaseModel, Field
from langchain_core.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI

class TicketTriage(BaseModel):
    priority: Literal["low", "medium", "high", "urgent"] = Field(description="Incident severity")
    team: Literal["billing", "auth", "platform", "integrations"] = Field(description="Owning team")
    needs_live_lookup: bool = Field(description="True if live order or invoice state is required")
    summary: str = Field(description="Concise 1-sentence engineering summary")

prompt = ChatPromptTemplate.from_messages([
    ("system", "Classify incoming B2B support tickets strictly according to the schema."),
    ("human", "{ticket}"),
])
model = ChatOpenAI(model="gpt-4o-mini", temperature=0)
triage_chain = prompt | model.with_structured_output(TicketTriage, include_raw=True)

res = triage_chain.invoke({"ticket": "Enterprise invoice #482 was declined twice during auto-pay."})
print("parsing_error ->", res["parsing_error"])
print("parsed ->", res["parsed"].model_dump())
print("usage ->", res["raw"].usage_metadata)`}],
 hood:`with_structured_output attaches the Pydantic JSON Schema directly to the provider request so the model conforms to the allowed Literal enums and field types. Setting include_raw=True preserves the underlying AIMessage so your service can track usage_metadata tokens and gracefully inspect parsing_error instead of crashing.`,
 run:{cmd:`$ python step02_structured.py
parsing_error -> None
parsed -> {'priority': 'high', 'team': 'billing', 'needs_live_lookup': True, 'summary': 'Enterprise invoice #482 failed auto-pay twice.'}
usage -> {'input_tokens': 134, 'output_tokens': 39, 'total_tokens': 173}`}},

{title:`Fan out retrieval and passthrough inputs with RunnableParallel`,
 what:`Use RunnableParallel and RunnablePassthrough to fetch supporting docs and pass the original user question into a grounded prompt without writing manual orchestration boilerplate.`,
 files:[{name:`step03_parallel.py`,lang:`py`,code:`from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough
from langchain_openai import ChatOpenAI

def fake_retriever(question: str) -> list[Document]:
    return [
        Document(page_content="Auto-pay retries 3 times over 72 hours.", metadata={"source": "billing-faq.md"}),
        Document(page_content="Expired cards trigger code expired_card.", metadata={"source": "stripe-codes.md"}),
    ]

def format_docs(docs: list[Document]) -> str:
    return "\\n".join(f"[{d.metadata['source']}] {d.page_content}" for d in docs)

prompt = ChatPromptTemplate.from_messages([
    ("system", "Answer using only the context and cite [source].\\n\\nContext:\\n{context}"),
    ("human", "{question}"),
])
rag_chain = (
    RunnableParallel(
        context=RunnableLambda(fake_retriever) | format_docs,
        question=RunnablePassthrough(),
    )
    | prompt | ChatOpenAI(model="gpt-4o-mini", temperature=0) | StrOutputParser()
)
print(rag_chain.invoke("How many times does auto-pay retry a declined invoice?"))`}],
 hood:`RunnableParallel executes its dict entries concurrently on the incoming string and produces {'context': '...', 'question': '...'}. Downstream, ChatPromptTemplate matches those keys to {context} and {question}, keeping the whole graph inspectable, streamable, and composable.`,
 run:{cmd:`$ python step03_parallel.py
Auto-pay retries a declined invoice 3 times over 72 hours [billing-faq.md].`}},

{title:`Split runbooks with metadata and query via tenant-filtered MMR`,
 what:`Split raw tenant documents using RecursiveCharacterTextSplitter, preserve tenant_id and source metadata on every chunk, index into a vector store, and query with MMR restricted to one tenant.`,
 files:[{name:`step04_retrieval.py`,lang:`py`,code:`from langchain_core.documents import Document
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

raw_docs = [
    Document(page_content="Acme SLA: P1 incidents receive a 15-minute response. Auto-pay retries 3 times.", metadata={"tenant_id": "acme", "source": "acme-sla.md"}),
    Document(page_content="Acme billing: Wire transfers settle in 2 business days with net-30 terms.", metadata={"tenant_id": "acme", "source": "acme-billing.md"}),
    Document(page_content="Globex SLA: Custom 5-minute paging with secret escalation key GX-99.", metadata={"tenant_id": "globex", "source": "globex-sla.md"}),
]
splitter = RecursiveCharacterTextSplitter(chunk_size=120, chunk_overlap=25, add_start_index=True)
chunks = splitter.split_documents(raw_docs)

store = InMemoryVectorStore.from_documents(chunks, embedding=OpenAIEmbeddings(model="text-embedding-3-small"))
acme_retriever = store.as_retriever(
    search_type="mmr",
    search_kwargs={"k": 2, "fetch_k": 6, "filter": lambda doc: doc.metadata["tenant_id"] == "acme"},
)
hits = acme_retriever.invoke("What is our P1 SLA and escalation policy?")
for h in hits:
    print(h.metadata["tenant_id"], "|", h.metadata["source"], "|", h.page_content)`}],
 hood:`split_documents copies parent metadata onto every child chunk and records start_index. At query time, the metadata filter excludes Globex chunks before MMR ranks candidates, preventing cross-tenant leakage while MMR promotes diverse chunks across acme-sla.md and acme-billing.md.`,
 run:{cmd:`$ python step04_retrieval.py
acme | acme-sla.md | Acme SLA: P1 incidents receive a 15-minute response. Auto-pay retries 3 times.
acme | acme-billing.md | Acme billing: Wire transfers settle in 2 business days with net-30 terms.`}},

{title:`Bind @tool functions and run the explicit ToolMessage loop`,
 what:`Define typed tools with @tool and Pydantic args_schema, bind them to a ChatModel, inspect ai_msg.tool_calls, execute every call, and return matching ToolMessage objects to complete the turn.`,
 files:[{name:`step05_tools.py`,lang:`py`,code:`import json
from pydantic import BaseModel, Field
from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI

class InvoiceArgs(BaseModel):
    invoice_id: str = Field(description="Numeric invoice identifier without #")

@tool(args_schema=InvoiceArgs)
def get_invoice_status(invoice_id: str) -> str:
    """Return live payment status and decline code for an invoice."""
    return json.dumps({"invoice_id": invoice_id, "status": "declined", "code": "expired_card"})

tools_by_name = {"get_invoice_status": get_invoice_status}
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0).bind_tools([get_invoice_status])

messages = [
    SystemMessage(content="Use tools for live invoice state; never guess."),
    HumanMessage(content="Why was invoice #482 declined?"),
]
ai_msg = llm.invoke(messages)
print("turn 1 tool_calls ->", ai_msg.tool_calls)
messages.append(ai_msg)

for tc in ai_msg.tool_calls:
    output = tools_by_name[tc["name"]].invoke(tc["args"])
    messages.append(ToolMessage(content=output, tool_call_id=tc["id"]))

final_msg = llm.invoke(messages)
print("turn 2 answer ->", final_msg.content)`}],
 hood:`Turn 1 returns an AIMessage with empty content and one entry in tool_calls carrying id='call_9f1a'. Your loop looks up the tool by name, runs it, and appends a ToolMessage with tool_call_id='call_9f1a' so turn 2 can synthesize a grounded reply.`,
 run:{cmd:`$ python step05_tools.py
turn 1 tool_calls -> [{'name': 'get_invoice_status', 'args': {'invoice_id': '482'}, 'id': 'call_9f1a', 'type': 'tool_call'}]
turn 2 answer -> Invoice #482 was declined because the card on file has expired (code: expired_card).`}},

{title:`Stream retriever milestones and tokens with astream_events v2`,
 what:`Consume astream_events(version="v2") over an async RAG pipeline so the caller receives source documents as soon as retrieval completes, followed immediately by token-by-token generation deltas.`,
 files:[{name:`step06_streaming.py`,lang:`py`,code:`import asyncio
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnablePassthrough
from langchain_openai import ChatOpenAI

async def retrieve_docs(q: str) -> list[Document]:
    await asyncio.sleep(0.05)
    return [Document(page_content="Refunds take 5-7 business days.", metadata={"source": "refunds.md"})]

prompt = ChatPromptTemplate.from_messages([
    ("system", "Answer concisely using context:\\n{context}"),
    ("human", "{question}"),
])
chain = (
    RunnableParallel(
        context=RunnableLambda(retrieve_docs).with_config(run_name="kb_retriever") | (lambda ds: ds[0].page_content),
        question=RunnablePassthrough(),
    )
    | prompt | ChatOpenAI(model="gpt-4o-mini", temperature=0) | StrOutputParser()
)

async def main():
    async for ev in chain.astream_events("How long do refunds take?", version="v2"):
        if ev["event"] == "on_chain_end" and ev["name"] == "kb_retriever":
            print("[milestone] sources:", [d.metadata["source"] for d in ev["data"]["output"]])
        elif ev["event"] == "on_chat_model_stream" and ev["data"]["chunk"].content:
            print(ev["data"]["chunk"].content, end="", flush=True)
    print()

asyncio.run(main())`}],
 hood:`astream_events(version="v2") instruments every nested runnable in the LCEL graph. Because no step buffers the model output with a blocking invoke(), the retriever milestone fires first and each AIMessageChunk streams to stdout as soon as the provider emits it.`,
 run:{cmd:`$ python step06_streaming.py
[milestone] sources: ['refunds.md']
Refunds take 5-7 business days to appear back on the original payment method.`}},

{title:`Manage per-session chat history with MessagesPlaceholder and trim_messages`,
 what:`Replace deprecated global ConversationBufferMemory with a stateless LCEL chain keyed by thread_id, trimming history to a strict token budget while keeping the system message and starting on a human turn.`,
 files:[{name:`step07_memory.py`,lang:`py`,code:`from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, trim_messages
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_openai import ChatOpenAI

model = ChatOpenAI(model="gpt-4o-mini", temperature=0)
trimmer = trim_messages(
    max_tokens=120,
    strategy="last",
    token_counter=len,  # illustrative counter; pass model or tiktoken counter in production
    include_system=True,
    allow_partial=False,
    start_on="human",
)
prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a concise Acme support engineer."),
    MessagesPlaceholder("history"),
    ("human", "{question}"),
])
session_store = {
    "acme:user-7": [
        HumanMessage("Earlier we checked invoice #101."),
        AIMessage("Invoice #101 was paid on March 2."),
        HumanMessage("Now check invoice #482."),
        AIMessage("Invoice #482 failed with expired_card."),
    ]
}
trimmed = trimmer.invoke(session_store["acme:user-7"])
print("kept turns ->", len(trimmed), "| first role ->", trimmed[0].type)
reply = (prompt | model).invoke({"history": trimmed, "question": "Which card code was that?"})
print("reply ->", reply.content)`}],
 hood:`Keeping session history in an external store keyed by tenant and user prevents cross-tenant leakage across concurrent requests. trim_messages drops the oldest turns cleanly while enforcing start_on='human' so providers never see a malformed assistant-first history. For durable multi-step workflows, plug the same pattern into LangGraph's checkpointer.`,
 run:{cmd:`$ python step07_memory.py
kept turns -> 2 | first role -> human
reply -> Invoice #482 failed with the decline code expired_card.`}},

{title:`Harden model calls with rate limiting, retries, and fallbacks`,
 what:`Attach an InMemoryRateLimiter to the primary ChatModel, add jittered retries for transient 429/503 faults, and configure a fallback model that activates cleanly when primary retries are exhausted.`,
 files:[{name:`step08_resilience.py`,lang:`py`,code:`from langchain_core.rate_limiters import InMemoryRateLimiter
from langchain_core.runnables import RunnableLambda

limiter = InMemoryRateLimiter(requests_per_second=5, check_every_n_seconds=0.05, max_bucket_size=5)
attempts = {"primary": 0, "backup": 0}

def flaky_primary(payload: dict) -> str:
    limiter.acquire(blocking=True)
    attempts["primary"] += 1
    raise TimeoutError("503 upstream timeout from primary provider")

def healthy_backup(payload: dict) -> str:
    attempts["backup"] += 1
    return f"Backup handled ticket #{payload['id']} cleanly."

primary = RunnableLambda(flaky_primary).with_retry(
    retry_if_exception_type=(TimeoutError,),
    wait_exponential_jitter=True,
    stop_after_attempt=2,
)
resilient = primary.with_fallbacks([RunnableLambda(healthy_backup)])

out = resilient.invoke({"id": 482})
print("output ->", out)
print("attempts ->", attempts)`}],
 hood:`with_retry executes primary twice (initial call plus one jittered retry) before propagating TimeoutError. Because flaky_primary raises instead of returning a sentinel error string, with_fallbacks catches the failure and invokes healthy_backup once, keeping the caller's contract intact.`,
 run:{cmd:`$ python step08_resilience.py
output -> Backup handled ticket #482 cleanly.
attempts -> {'primary': 2, 'backup': 1}`}},

{title:`Instrument nested runs with callbacks and RunnableConfig propagation`,
 what:`Write a lightweight BaseCallbackHandler that logs run start/end latency and tags, then forward RunnableConfig explicitly inside a custom RunnableLambda so inner spans stay linked in LangSmith.`,
 files:[{name:`step09_callbacks.py`,lang:`py`,code:`import time
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.runnables import RunnableConfig, RunnableLambda

class TimingAuditHandler(BaseCallbackHandler):
    def __init__(self):
        self.starts = {}
    def on_chain_start(self, serialized, inputs, *, run_id, tags=None, metadata=None, **kwargs):
        self.starts[run_id] = time.perf_counter()
        print(f"START {kwargs.get('name')} tags={tags} tenant={(metadata or {}).get('tenant_id')}")
    def on_chain_end(self, outputs, *, run_id, **kwargs):
        ms = (time.perf_counter() - self.starts.pop(run_id)) * 1000
        print(f"END   run={str(run_id)[:8]} latency_ms={ms:.1f}")

inner = RunnableLambda(lambda x: x.upper()).with_config(run_name="normalize_ticket")

def outer_step(payload: dict, config: RunnableConfig) -> str:
    return inner.invoke(payload["text"], config=config)

pipeline = RunnableLambda(outer_step).with_config(run_name="triage_entry")
handler = TimingAuditHandler()
res = pipeline.invoke(
    {"text": "invoice #482 declined"},
    config={"callbacks": [handler], "tags": ["prod", "v2"], "metadata": {"tenant_id": "acme"}},
)
print("result ->", res)`}],
 hood:`Accepting config: RunnableConfig in outer_step and forwarding config=config to inner.invoke() preserves the parent-child span relationship, custom callback handler, tags, and tenant metadata. With LANGSMITH_TRACING=true, the exact same config tree populates LangSmith without extra instrumentation code.`,
 run:{cmd:`$ python step09_callbacks.py
START triage_entry tags=['prod', 'v2'] tenant=acme
START normalize_ticket tags=['prod', 'v2'] tenant=acme
END   run=7f2c9a10 latency_ms=0.2
END   run=3b81d4e2 latency_ms=0.6
result -> INVOICE #482 DECLINED`}},

{title:`Gate prompt and retriever edits with an offline evaluation harness`,
 what:`Run a compact golden dataset evaluation comparing two prompt/chain variants on schema accuracy, required citation grounding, and p95 latency—the same evaluator pattern used in LangSmith evaluate().`,
 files:[{name:`step10_evals.py`,lang:`py`,code:`import statistics

GOLDEN = [
    {"q": "Auto-pay retries?", "want_team": "billing", "want_cite": "billing-faq.md"},
    {"q": "SAML loop on login?", "want_team": "auth", "want_cite": "sso-guide.md"},
    {"q": "Webhook 502 errors?", "want_team": "integrations", "want_cite": "webhooks.md"},
]
RUNS = {
    "v1_prompt": [
        {"team": "billing", "answer": "Retries 3 times.", "ms": 380},
        {"team": "auth", "answer": "Check ACS URL [sso-guide.md].", "ms": 410},
        {"team": "platform", "answer": "Inspect gateway logs.", "ms": 450},
    ],
    "v2_grounded": [
        {"team": "billing", "answer": "Retries 3 times [billing-faq.md].", "ms": 460},
        {"team": "auth", "answer": "Check ACS URL [sso-guide.md].", "ms": 490},
        {"team": "integrations", "answer": "Verify endpoint TLS [webhooks.md].", "ms": 510},
    ],
}

def evaluate_variant(name: str, outputs: list[dict]) -> dict:
    team_ok = sum(o["team"] == g["want_team"] for o, g in zip(outputs, GOLDEN))
    cite_ok = sum(g["want_cite"] in o["answer"] for o, g in zip(outputs, GOLDEN))
    p95 = max(o["ms"] for o in outputs)
    mean_ms = statistics.mean(o["ms"] for o in outputs)
    return {"variant": name, "team_acc": f"{team_ok}/{len(GOLDEN)}", "cite_acc": f"{cite_ok}/{len(GOLDEN)}", "mean_ms": int(mean_ms), "p95_ms": p95}

for variant, rows in RUNS.items():
    print(evaluate_variant(variant, rows))`}],
 hood:`Instead of eyeballing a single chat response after editing a prompt, an evaluation dataset measures deterministic criteria (exact team classification, mandatory source citation) alongside latency. In LangSmith, the same evaluators run automatically over versioned datasets built from production traces.`,
 run:{cmd:`$ python step10_evals.py
{'variant': 'v1_prompt', 'team_acc': '2/3', 'cite_acc': '1/3', 'mean_ms': 413, 'p95_ms': 450}
{'variant': 'v2_grounded', 'team_acc': '3/3', 'cite_acc': '3/3', 'mean_ms': 486, 'p95_ms': 510}`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'langchain-q-01',short:`Runnable contract`,q:`Which set of synchronous methods does every LangChain Runnable implement so components compose cleanly in LCEL?`,
 opts:["invoke, batch, and stream","compile, execute, and finalize with automatic caching","run, predict, and apply for legacy string templates","dispatch, schedule, and flush across worker queues"],ans:0,
 exp:`Every Runnable implements invoke (single input), batch (list of inputs), and stream (incremental output), plus async twins ainvoke, abatch, and astream.`},

{id:'langchain-q-02',short:`RunnableParallel`,q:`What does RunnableParallel(context=retriever, question=RunnablePassthrough()) pass to the next step in an LCEL pipe?`,
 opts:["A tuple of two raw iterators that must be manually unpacked","A dict with context and question keys run concurrently","Two separate sequential requests sent one after the other","A single concatenated string merging both branches together"],ans:1,
 exp:`RunnableParallel runs each branch concurrently on the same input and combines the results into a dict whose keys match downstream prompt variables.`},

{id:'langchain-q-03',short:`Prompt braces`,q:`You include a literal JSON example {"priority": "high"} inside a ChatPromptTemplate system message and get KeyError: 'priority'. How do you fix it?`,
 opts:["Switch from ChatPromptTemplate to raw Python f-strings everywhere","Wrap the JSON example inside a MessagesPlaceholder variable block","Escape literal braces as {{ and }} in the template","Pass partial_variables={'priority': 'high'} on every model call"],ans:2,
 exp:`ChatPromptTemplate uses Python-style {var} placeholders, so literal braces must be doubled as {{ and }} to avoid being parsed as input variables.`},

{id:'langchain-q-04',short:`MessagesPlaceholder`,q:`When should you place a MessagesPlaceholder inside a ChatPromptTemplate?`,
 opts:["When binding a single scalar string variable like tenant_id","When converting an AIMessage response back into a plain string","When replacing a vector store filter with a static prompt value","When splicing a dynamic list of typed messages (e.g. history)"],ans:3,
 exp:`MessagesPlaceholder inserts an arbitrary list of System/Human/AI/Tool messages into the prompt while preserving each message's role.`},

{id:'langchain-q-05',short:`Structured outputs`,q:`Why pass include_raw=True to model.with_structured_output(TicketTriage)?`,
 opts:["To keep raw AIMessage usage metadata and parsing_error","To skip Pydantic schema validation and return unparsed text","To force the provider to stream incomplete JSON fragments","To disable tool calling and fall back to regex extraction"],ans:0,
 exp:`include_raw=True returns {'raw': AIMessage, 'parsed': TicketTriage | None, 'parsing_error': Exception | None}, preserving token usage and letting you handle parse failures cleanly.`},

{id:'langchain-q-06',short:`bind_tools behavior`,q:`What happens right after you call model.bind_tools([lookup_order]).invoke("Check order 482")?`,
 opts:["LangChain executes lookup_order automatically and returns the final answer","The model returns an AIMessage containing tool_calls for your code to run","The model mutates the database directly on the provider's remote server","LangChain caches the tool result inside ConversationBufferMemory"],ans:1,
 exp:`bind_tools only sends tool schemas to the model. Your runtime (or a LangGraph ToolNode) must execute the requested tool_calls and send ToolMessages back.`},

{id:'langchain-q-07',short:`ToolMessage ID`,q:`After executing a tool requested in ai_msg.tool_calls, what MUST the ToolMessage include so the next model call succeeds?`,
 opts:["The raw Python source code of the decorated tool function","The vector store document IDs retrieved earlier in the chain","The exact tool_call_id matching the call in ai_msg","A brand-new random UUID generated by the client application"],ans:2,
 exp:`Chat model APIs strictly require every assistant tool_call to be followed by a ToolMessage carrying the exact matching tool_call_id.`},

{id:'langchain-q-08',short:`@tool schema`,q:`Where does LangChain get the parameter schema and tool description sent to the ChatModel for an @tool function?`,
 opts:["From runtime stack traces captured during the first invocation","From environment variables configured inside LangSmith projects","From the return value produced when the tool runs on startup","From its docstring, type hints, and optional args_schema"],ans:3,
 exp:`@tool inspects the function name, docstring, Python type annotations, and optional Pydantic args_schema to build the JSON schema shown to the model.`},

{id:'langchain-q-09',short:`Chunk overlap`,q:`Why configure chunk_overlap > 0 on RecursiveCharacterTextSplitter when ingesting technical manuals?`,
 opts:["To preserve sentences and context split across chunk borders","To guarantee every chunk has an identical character length","To deduplicate identical documents stored in the vector index","To encrypt sensitive metadata fields before computing embeddings"],ans:0,
 exp:`Overlap repeats a small window of trailing text at the start of the next chunk so facts spanning a split boundary remain retrievable.`},

{id:'langchain-q-10',short:`MMR retrieval`,q:`When is search_type="mmr" preferable to standard top-k similarity search on a vector store?`,
 opts:["When you need exact SQL joins across normalized database tables","When near-duplicate chunks crowd out other relevant facts","When you want to bypass metadata filters for faster queries","When documents are shorter than a single embedding vector"],ans:1,
 exp:`Maximal Marginal Relevance fetches a wider candidate pool and selects chunks that balance query relevance with diversity across documents.`},

{id:'langchain-q-11',short:`Tenant isolation`,q:`In a shared vector store holding documents for 100 enterprise tenants, how should you enforce tenant isolation during RAG?`,
 opts:["Instruct the system prompt to ignore chunks from other tenants","Hash the user question before passing it to the chat model","Enforce tenant_id in the retriever's metadata filter query","Sort retrieved chunks alphabetically by source filename first"],ans:2,
 exp:`Prompt instructions are not an access control. Enforcing tenant_id in the vector store metadata filter ensures foreign documents never enter the prompt.`},

{id:'langchain-q-12',short:`Shared memory bug`,q:`Why is attaching a legacy ConversationBufferMemory instance to a module-level chain unsafe in a multi-user FastAPI app?`,
 opts:["It disables async streaming on all FastAPI WebSocket routes","It encrypts every message with a different key on each turn","It refuses to store more than three consecutive user turns","Concurrent users share one mutable buffer, leaking chats"],ans:3,
 exp:`Legacy memory classes hold mutable state on the chain object itself; under concurrent traffic, users overwrite and read each other's conversation history.`},

{id:'langchain-q-13',short:`trim_messages`,q:`What does passing include_system=True and start_on="human" to trim_messages guarantee?`,
 opts:["System instructions stay intact and history starts on a human turn","All tool messages are permanently archived into a vector store","Every assistant message is truncated to fifty characters max","The model automatically summarizes dropped turns using zero tokens"],ans:0,
 exp:`include_system=True keeps the system prompt while trimming older turns, and start_on="human" prevents malformed histories starting with an AI or orphaned Tool message.`},

{id:'langchain-q-14',short:`Broken streaming`,q:`Your LCEL chain supports streaming, yet wrapping the final step in RunnableLambda(lambda x: model.invoke(x)) stops tokens from streaming. Why?`,
 opts:["RunnableLambda disables UTF-8 decoding on provider HTTP streams","Calling invoke() inside the lambda buffers the full result","LCEL chains cannot stream whenever a prompt template is present","Providers only stream when max_concurrency is explicitly set to 1"],ans:1,
 exp:`Calling invoke() eagerly waits for the complete response before returning; keep native Runnables in the pipe (or use a generator/RunnableGenerator) to preserve streaming.`},

{id:'langchain-q-15',short:`astream_events`,q:`Why choose chain.astream_events(payload, version="v2") over chain.astream(payload) in a RAG chat backend?`,
 opts:["astream_events bypasses model rate limits on high-traffic endpoints","astream_events caches embeddings automatically in local memory","It emits nested retriever and tool milestones alongside tokens","It converts unstructured prose into validated Pydantic objects"],ans:2,
 exp:`astream only yields final output chunks, whereas astream_events v2 exposes lifecycle events for intermediate retrievers, tools, and chat model token deltas.`},

{id:'langchain-q-16',short:`Batch concurrency`,q:`Calling chain.batch(items) on 300 tickets triggers immediate HTTP 429 rate-limit errors. What is the cleanest fix?`,
 opts:["Replace batch() with a recursive RunnableParallel across all 300 items","Set temperature=0 so the provider skips request rate limiting","Remove StrOutputParser so each request consumes fewer sockets","Pass config={'max_concurrency': N} and attach a rate limiter"],ans:3,
 exp:`Setting max_concurrency in RunnableConfig caps in-flight requests, and pairing it with a rate limiter paces calls within provider RPM/TPM limits.`},

{id:'langchain-q-17',short:`Retry vs fallback`,q:`How do with_retry and with_fallbacks complement each other on a ChatModel?`,
 opts:["with_retry handles brief blips; with_fallbacks switches models","with_retry validates Pydantic schemas; with_fallbacks formats prompts","with_retry caches identical inputs; with_fallbacks splits chunks","with_retry logs to LangSmith; with_fallbacks trims chat history"],ans:0,
 exp:`Use bounded jittered retries for brief transient errors (429/503) and with_fallbacks to fail over to a secondary model or provider during sustained outages.`},

{id:'langchain-q-18',short:`Config propagation`,q:`Inside a custom RunnableLambda that invokes a sub-chain, how do you keep LangSmith traces and custom callbacks linked to the parent run?`,
 opts:["Create a new global CallbackManager inside the lambda body","Accept config: RunnableConfig and pass it to inner calls","Set LANGSMITH_TRACING=false on the outer chain invocation","Return the callback list inside the final AIMessage content"],ans:1,
 exp:`When a custom function accepts config: RunnableConfig and forwards config=config to nested runnables, parent run IDs, tags, metadata, and callbacks propagate intact.`},

{id:'langchain-q-19',short:`LangSmith evals`,q:`What is the primary value of exporting production failure traces from LangSmith into an evaluation dataset?`,
 opts:["It automatically fine-tunes the base model weights every night","It compresses vector store embeddings to reduce storage costs","It turns real bugs into repeatable regression tests for edits","It replaces authentication tokens across staging environments"],ans:2,
 exp:`Curating production edge cases into versioned datasets lets teams measure schema validity, grounding, and latency before shipping prompt or retriever changes.`},

{id:'langchain-q-20',short:`Choosing LangGraph`,q:`When should you move orchestration from plain LCEL to LangGraph?`,
 opts:["Whenever you want to format a single ChatPromptTemplate string","Whenever you need to split a PDF into overlapping text chunks","Whenever you only call one OpenAI endpoint with zero tools","When you need cycles, durable checkpoints, or human approvals"],ans:3,
 exp:`LCEL excels at acyclic pipelines; LangGraph adds stateful graphs, bounded agent cycles, durable checkpointers per thread_id, and human-in-the-loop interrupts.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'langchain-d-01',title:`ChatPromptTemplate crashes immediately with KeyError: 'priority'`,
 symptom:`KeyError: "Input to ChatPromptTemplate is missing variables {'\"priority\"'}.
Expected: ['\"priority\"', 'ticket']
Received: ['ticket']"`,
 file:`triage.py`,lang:`py`,code:`prompt = ChatPromptTemplate.from_messages([
    ("system", 'Respond with JSON: {"priority": "high"}'),  # look here: single braces inside template
    ("human", "{ticket}"),
])
chain = prompt | model
chain.invoke({"ticket": "Login broken"})`,
 opts:["Literal JSON braces must be doubled as {{ and }}","ChatPromptTemplate does not support system messages with JSON","The ticket variable must be passed as a list of Document objects","ChatOpenAI requires StrOutputParser before invoking any prompt"],ans:0,
 exp:`Single braces inside ChatPromptTemplate are parsed as template variables. Escape literal braces as {{ and }} (or better, enforce output with with_structured_output).`},

{id:'langchain-d-02',title:`Provider returns 400 after a parallel tool-call turn`,
 symptom:`BadRequestError: Error code: 400 - An assistant message with 'tool_calls'
must be followed by tool messages responding to each 'tool_call_id'.
The following tool_call_ids did not have response messages: call_8b2d`,
 file:`tool_loop.py`,lang:`py`,code:`ai_msg = llm_with_tools.invoke(messages)
messages.append(ai_msg)
tc = ai_msg.tool_calls[0]                                   # look here: only handles first call
out = tools[tc["name"]].invoke(tc["args"])
messages.append(ToolMessage(content=out, tool_call_id=tc["id"]))
return llm_with_tools.invoke(messages)`,
 opts:["ToolMessage cannot be used when more than one tool is bound","Only the first tool_call got a matching ToolMessage","The assistant message should be deleted before appending ToolMessage","tool_call_id must be replaced with the function name string"],ans:1,
 exp:`The model emitted multiple parallel tool_calls, and the code only executed tool_calls[0]. Loop over every call in ai_msg.tool_calls and append a ToolMessage per tool_call_id.`},

{id:'langchain-d-03',title:`Enterprise users see other customers' tickets in chat replies`,
 symptom:`User A (Tenant Acme): "What did I just ask about?"
Assistant: "You asked about Globex invoice #991 and their wire limit."
FastAPI worker has 1 shared global chain initialized at import time.`,
 file:`server.py`,lang:`py`,code:`memory = ConversationBufferMemory(return_messages=True)     # look here: module-level singleton memory
bot = ConversationChain(llm=model, memory=memory)

@app.post("/chat")
def chat(req: ChatRequest):
    return {"reply": bot.predict(input=req.message)}`,
 opts:["FastAPI caches POST JSON bodies across different client IPs","OpenAI models remember previous HTTP requests on the same key","One shared mutable memory instance is reused across users","return_messages=True broadcasts history to every open socket"],ans:2,
 exp:`A global ConversationBufferMemory stores every user's turns in one shared list. Make the chain stateless, load history per authenticated thread_id, and trim with trim_messages (or use LangGraph checkpointers).`},

{id:'langchain-d-04',title:`Streaming chat endpoint waits 6 seconds then dumps the full reply`,
 symptom:`TTFT (time to first token): 6,140 ms; total response time: 6,145 ms.
SSE client receives 1 giant chunk instead of incremental tokens.`,
 file:`stream_rag.py`,lang:`py`,code:`def answer_step(payload: dict) -> str:
    msg = (prompt | model).invoke(payload)                  # look here: eager invoke inside lambda
    return msg.content.strip()

rag_chain = RunnableParallel(context=retriever, question=RunnablePassthrough()) | RunnableLambda(answer_step)
for chunk in rag_chain.stream("How do refunds work?"):
    send_sse(chunk)`,
 opts:["RunnableParallel always disables streaming for downstream steps","SSE endpoints cannot stream strings parsed with strip()","ChatOpenAI only streams when temperature is set above 0.5","Calling invoke() inside RunnableLambda buffers the full reply"],ans:3,
 exp:`answer_step calls invoke(), forcing the model to finish before yielding anything. Pipe prompt | model | StrOutputParser() directly in LCEL so tokens stream incrementally.`},

{id:'langchain-d-05',title:`Tool-enabled assistant returns blank answers to live status questions`,
 symptom:`User: "Why was invoice #482 declined?"
HTTP 200 {"reply": ""}
LangSmith shows AIMessage(content="", tool_calls=[{"name": "get_invoice_status", ...}]).`,
 file:`support_bot.py`,lang:`py`,code:`llm = ChatOpenAI(model="gpt-4o-mini").bind_tools([get_invoice_status])
chain = prompt | llm | StrOutputParser()                    # look here: discards tool_calls
reply = chain.invoke({"question": "Why was invoice #482 declined?"})`,
 opts:["StrOutputParser strips tool_calls and emits empty content","get_invoice_status returned None because it lacked a docstring","bind_tools automatically suppresses replies when temperature is 0","ChatPromptTemplate removed the invoice number during formatting"],ans:0,
 exp:`When the model decides to call a tool, AIMessage.content is usually empty and the action sits in AIMessage.tool_calls. Inspect tool_calls, run the tool, append a ToolMessage, and invoke again (or use LangGraph).`},

{id:'langchain-d-06',title:`RAG assistant leaks Tenant B's private SLA to Tenant A`,
 symptom:`Tenant A asks: "List all P1 response SLAs including special enterprise tiers."
Retrieved docs: [acme-sla.md (score 0.84), globex-sla.md (score 0.89)]
Answer quotes Globex's confidential 5-minute escalation code.`,
 file:`rag_service.py`,lang:`py`,code:`prompt = ChatPromptTemplate.from_messages([
    ("system", "Only answer for tenant {tenant_id}. Ignore other tenants.\\n{context}"),
    ("human", "{question}"),
])
retriever = shared_vectorstore.as_retriever(search_kwargs={"k": 4})  # look here: no metadata filter`,
 opts:["The embedding model mixed up the English spelling of both tenants","Retriever queries lack a tenant_id metadata pre-filter","k=4 is too small, causing the vector store to fall back to scan all","System messages cannot reference {tenant_id} alongside {context}"],ans:1,
 exp:`Prompt instructions do not enforce authorization. Filter by tenant_id inside the vector store retriever query so foreign documents are never retrieved or placed into context.`},

{id:'langchain-d-07',title:`Structured triage worker crashes with unhandled ValidationError`,
 symptom:`pydantic_core._pydantic_core.ValidationError: 1 validation error for TicketTriage
priority: Input should be 'low', 'medium' or 'high' [input_value='critical']
Worker drops message without logging token usage or retrying.`,
 file:`worker.py`,lang:`py`,code:`structured = model.with_structured_output(TicketTriage)     # look here: raw message & error not captured
triage = structured.invoke(ticket_text)
save_ticket(triage.priority, triage.summary)`,
 opts:["Pydantic Literal fields are unsupported by with_structured_output","The model returned XML instead of JSON because temperature was 0","include_raw=True and error handling are missing on parse","TicketTriage must inherit from BaseTool instead of BaseModel"],ans:2,
 exp:`Use with_structured_output(TicketTriage, include_raw=True) to inspect parsing_error and raw usage_metadata cleanly, and attach a retry or fallback path for schema mismatches.`},

{id:'langchain-d-08',title:`Backup fallback model never fires during a primary provider outage`,
 symptom:`Primary provider returns HTTP 503 for 15 minutes.
Users receive "TEMP_ERROR" text; backup model request count stays at 0.`,
 file:`resilient.py`,lang:`py`,code:`def call_primary(x):
    try:
        return primary_model.invoke(x).content
    except Exception:
        return "TEMP_ERROR"                                 # look here: swallows exception

safe_chain = RunnableLambda(call_primary).with_fallbacks([backup_model | StrOutputParser()])`,
 opts:["with_fallbacks only triggers on HTTP 429, never on HTTP 503","backup_model must use the exact same provider SDK as primary","RunnableLambda cannot be chained ahead of with_fallbacks","Swallowing exceptions stops with_fallbacks from firing"],ans:3,
 exp:`with_fallbacks only runs when the primary runnable raises an exception. Returning "TEMP_ERROR" marks the run as succeeded, so the fallback never executes.`},

{id:'langchain-d-09',title:`Nightly backfill triggers a 429 storm and stalls live traffic`,
 symptom:`Job runs chain.batch(tickets) over 400 tickets.
Within 1.2 s: 340 requests fail with 429 RateLimitError; live chat p99 spikes 5x.`,
 file:`backfill.py`,lang:`py`,code:`tickets = load_nightly_tickets(limit=400)
# look here: no concurrency cap or rate limiter configured
results = triage_chain.batch(tickets)`,
 opts:["batch() launched unbounded concurrency with no rate limit","batch() runs sequentially, causing HTTP connections to time out","StrOutputParser duplicates every request inside batch() calls","400 items exceed Python's maximum list length for Runnable"],ans:0,
 exp:`Calling batch() without config={'max_concurrency': N} or a rate limiter fires hundreds of requests simultaneously. Bound max_concurrency and pace outbound traffic with a rate limiter.`},

{id:'langchain-d-10',title:`Nested sub-chain runs show up as orphan root traces in LangSmith`,
 symptom:`LangSmith shows root trace "ticket_api" (0 child spans, tag="prod")
and separate untagged root trace "ChatOpenAI" with no tenant_id metadata.`,
 file:`pipeline.py`,lang:`py`,code:`def run_classifier(payload: dict) -> str:                   # look here: config not accepted or forwarded
    return classifier_chain.invoke(payload)

entry = RunnableLambda(run_classifier).with_config(run_name="ticket_api")
entry.invoke({"ticket": text}, config={"tags": ["prod"], "metadata": {"tenant_id": "acme"}})`,
 opts:["LangSmith drops child spans whenever run_name is customized","run_classifier failed to accept and forward RunnableConfig","Tags and metadata only apply to PromptTemplate, not ChatModels","RunnableLambda strips metadata unless return_exceptions is True"],ans:1,
 exp:`Custom Python functions wrapped in RunnableLambda must declare config: RunnableConfig and pass config=config to any nested runnable calls so trace hierarchy, tags, and callbacks stay connected.`}
];
