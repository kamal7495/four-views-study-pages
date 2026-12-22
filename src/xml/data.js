/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'wellformed-valid',short:'Well-formed vs valid',title:`Well-formed XML vs valid XML: syntax rules before schema contracts`,
 body:[
  `Well-formedness is the hard floor of XML 1.0: a document must have exactly one root element, properly nested and case-sensitive start/end tags, quoted attribute values, escaped reserved characters ([[&lt;]], [[&amp;]], [[&gt;]] in text, plus [[&quot;]] or [[&apos;]] inside attributes), and an encoding that matches the actual byte stream (UTF-8 by default if no [[<?xml ...?>]] prolog or BOM says otherwise). Any violation is a fatal error—an XML parser must halt immediately rather than guess like an HTML browser.`,
  `Validity is a second, stricter layer: a well-formed document is valid only when it conforms to a declared grammar such as an XSD schema, DTD, or RELAX NG schema. Use [[<![CDATA[...]]>]] sparingly for raw text containing many angle brackets (remembering it cannot contain the sequence [[ ]]> ]]), and never confuse a parser accepting well-formed syntax with a business contract having been checked.`],
 analogy:`Well-formed XML is a grammatically spelled English sentence; valid XML is a completed tax form where every box has the exact type, length, and required fields the agency expects.`,
 codes:[
  {file:'Instead of: unescaped ampersands, mismatched case, and two roots',lang:'xml',code:`<Tx id=42>
  <Payee>Smith & Sons</Payee>
  <Amt>100.00</amt>
</Tx>
<Summary>1</Summary>`},
  {file:'Try: single root, quoted attributes, exact tag case, escaped text',lang:'xml',code:`<?xml version="1.0" encoding="UTF-8"?>
<Batch>
  <Tx id="42">
    <Payee>Smith &amp; Sons</Payee>
    <Amt>100.00</Amt>
  </Tx>
</Batch>`}],
 say:`Well-formedness enforces XML 1.0 syntax—one root, strict nesting, quoted attributes, and escaped characters—while validity verifies that a well-formed document satisfies a schema such as XSD.`},

{id:'namespaces',short:'XML namespaces',title:`Namespaces: default, prefixed, targetNamespace and elementFormDefault`,
 body:[
  `XML namespaces prevent tag collisions across standards by pairing each local name with a URI—such as [[urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10]]—so a [[<Header>]] in SOAP never collides with a [[<Header>]] in a payment payload. A namespace URI is an identifier, not a URL the parser fetches. You declare either a default namespace ([[xmlns="urn:pay:v1"]]) that applies to unprefixed elements in scope, or a prefixed binding ([[xmlns:p="urn:pay:v1"]]) used as [[<p:Batch>]].`,
  `Two subtle rules cause the majority of real-world bugs. First, unprefixed attributes NEVER inherit the default namespace: in [[<Amt xmlns="urn:pay:v1" ccy="EUR">]], [[Amt]] is in [[urn:pay:v1]] while [[ccy]] has no namespace unless explicitly prefixed. Second, an XSD's [[targetNamespace]] declares which namespace it defines, and [[elementFormDefault="qualified"]] (almost always the right setting) requires locally declared child elements to be in that target namespace instead of unqualified.`],
 analogy:`Namespaces are Java package names: two libraries can both define a Payment class without colliding, and prefixes are just short local import aliases that can differ between documents.`,
 codes:[
  {file:'Instead of: assuming attributes inherit xmlns or leaving elementFormDefault unset',lang:'xml',code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1">
  <!-- elementFormDefault defaults to "unqualified" -->
  <xs:element name="Batch">
    <xs:complexType><xs:sequence>
      <xs:element name="Tx" type="xs:string"/>   <!-- expects NO namespace on Tx! -->
    </xs:sequence></xs:complexType>
  </xs:element>
</xs:schema>`},
  {file:'Try: explicit elementFormDefault="qualified" matching default xmlns instances',lang:'xml',code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1"
           xmlns:tns="urn:pay:v1"
           elementFormDefault="qualified">
  <xs:element name="Batch" type="tns:BatchType"/>
</xs:schema>
<!-- Instance: <Batch xmlns="urn:pay:v1"><Tx>ok</Tx></Batch> -->`}],
 say:`Prefixes are just aliases for namespace URIs; default namespaces apply to unprefixed elements but never to unprefixed attributes, and setting elementFormDefault="qualified" keeps local elements in the targetNamespace.`},

{id:'parsers',short:'DOM, SAX, StAX',title:`Parsers: DOM tree vs SAX push vs StAX pull streaming`,
 body:[
  `Choosing the wrong XML parser turns routine batch files into production OOM kills. [[DOM]] ([[DocumentBuilder]]) parses the entire document into an in-memory object graph, giving random access, XPath, and XMLDSig tree manipulation—at a cost of roughly 4x to 5x the raw XML size in RAM (a 500 MB feed consumes ~2.5 GB of heap). [[SAX]] is a forward-only push parser that invokes callbacks ([[startElement]], [[characters]], [[endElement]]) in O(depth) memory, but forces you to maintain awkward manual state machines and remember that [[characters()]] can split text across arbitrary buffer chunks.`,
  `[[StAX]] ([[XMLStreamReader]] / [[XMLEventReader]]) is a forward-only pull parser: your application drives the loop, stops early whenever it finds what it needs, and keeps O(1) heap regardless of file size. The gold-standard enterprise pattern for multi-hundred-megabyte feeds is hybrid streaming: use StAX to advance to each repeating [[<Tx>]] or [[<trade>]] element and hand that small subtree to JAXB or a tiny DOM fragment.`],
 analogy:`DOM photocopies the entire 1,000-page ledger onto your desk; SAX reads it aloud at full speed while you scribble notes; StAX lets you turn one page at a time at your own pace and stop when done.`,
 codes:[
  {file:'Instead of: loading a 500 MB settlement feed into a DOM tree',lang:'java',code:`DocumentBuilder db = DocumentBuilderFactory.newInstance().newDocumentBuilder();
Document doc = db.parse(new File("eod-trades-500mb.xml")); // ~2.5 GB heap -> OOM
NodeList txs = doc.getElementsByTagNameNS("urn:pay:v1", "Tx");`},
  {file:'Try: StAX pull loop handing one small element at a time to JAXB',lang:'java',code:`XMLStreamReader r = staxFactory.createXMLStreamReader(inputStream);
while (r.hasNext()) {
    if (r.next() == XMLStreamConstants.START_ELEMENT && "Tx".equals(r.getLocalName())) {
        Tx tx = unmarshaller.unmarshal(r, Tx.class).getValue(); // O(1) heap
        process(tx);
    }
}`}],
 say:`Use DOM only for small documents needing random access or XMLDSig; for large feeds use StAX pull streaming—often paired with chunked JAXB unmarshalling—for flat O(1) memory and clean control flow.`},

{id:'xsd-structure',short:'XSD complex types',title:`XSD 1.0/1.1 structures: complexType, compositors and assertions`,
 body:[
  `An XSD [[complexType]] models elements that carry child elements or attributes, using one of three compositors. [[xs:sequence]] enforces strict child order (the default workhorse in ISO 20022 and FpML), [[xs:choice]] acts as a discriminated union where exactly one branch appears (e.g., either [[<Iban>]] or [[<AccountNumber>]]), and [[xs:all]] allows unordered children (limited to [[maxOccurs="1"]] per child in XSD 1.0, relaxed in XSD 1.1). Cardinality is controlled by [[minOccurs]] and [[maxOccurs]] (both default to [[1]]), while [[nillable="true"]] lets an instance explicitly send [[<TaxId xsi:nil="true"/>]] to distinguish null from absent.`,
  `XSD 1.0 can only validate grammar and single-field datatypes; it cannot check cross-field invariants such as "header [[CtrlSum]] equals the sum of all [[Tx/Amt]] values" or "[[EndDate]] is after [[StartDate]]". XSD 1.1 solves this cleanly with [[xs:assert]] expressions evaluated in XPath 2.0 (supported by Xerces-J 2.12+ XML Schema 1.1 and Saxon-EE), replacing brittle Schematron sidecars when your runtime supports 1.1.`],
 analogy:`xs:sequence is a checklist in strict order, xs:choice is a fork in the road where you pick one path, and XSD 1.1 xs:assert is the auditor who checks that the column totals actually add up.`,
 codes:[
  {file:'Instead of: optional fields with no mutual exclusion or cross-field check',lang:'xml',code:`<xs:complexType name="AccountType">
  <xs:sequence>
    <xs:element name="Iban" type="xs:string" minOccurs="0"/>
    <xs:element name="Bban" type="xs:string" minOccurs="0"/> <!-- allows BOTH or NEITHER! -->
  </xs:sequence>
</xs:complexType>`},
  {file:'Try: xs:choice for mutually exclusive branches and XSD 1.1 xs:assert',lang:'xml',code:`<xs:complexType name="BatchType">
  <xs:sequence>
    <xs:element name="CtrlSum" type="tns:MoneyType"/>
    <xs:choice>
      <xs:element name="Iban" type="tns:IbanType"/>
      <xs:element name="Bban" type="tns:BbanType"/>
    </xs:choice>
    <xs:element name="Tx" type="tns:TxType" maxOccurs="unbounded"/>
  </xs:sequence>
  <xs:assert test="tns:CtrlSum eq sum(tns:Tx/tns:Amt)"/>
</xs:complexType>`}],
 say:`I use xs:sequence for ordered contracts, xs:choice for discriminated unions, nillable for explicit nulls, and XSD 1.1 xs:assert (or Schematron on 1.0 stacks) for cross-field invariants.`},

{id:'xsd-facets',short:'Simple types, facets',title:`Simple types, facets and substitution groups`,
 body:[
  `Never leave financial or identifier fields as bare [[xs:string]] or [[xs:float]]. Derive named [[xs:simpleType]] restrictions from exact built-in primitives—especially [[xs:decimal]] (exact base-10 arithmetic, never binary IEEE-754 [[xs:double]] for money), [[xs:dateTime]] with timezone patterns, and [[xs:token]] (which collapses whitespace). Constrain them with facets: [[pattern]] (implicitly anchored regex—no [[^]] or [[$]] needed), [[totalDigits]] and [[fractionDigits]], [[minInclusive]]/[[maxInclusive]], [[minLength]]/[[maxLength]], and [[enumeration]].`,
  `When a schema needs extensible polymorphism across modules—such as FpML trade products ([[<fxSingleLeg>]], [[<swap>]]) appearing wherever an abstract [[<product>]] element is expected—use a [[substitutionGroup]] referencing an [[abstract="true"]] head element. Unlike a hardcoded [[xs:choice]], a substitution group lets downstream schemas add new concrete member elements in their own files without editing the core schema.`],
 analogy:`Facets are precision machined tolerances on a bolt; a substitution group is an abstract plugin socket that lets new modules drop in valid shapes without rewriting the core chassis.`,
 codes:[
  {file:'Instead of: xs:double for currency and loose strings for codes',lang:'xml',code:`<xs:element name="Amt" type="xs:double"/>       <!-- binary float drift -->
<xs:element name="Ccy" type="xs:string"/>       <!-- accepts "euro", "", "123" -->`},
  {file:'Try: exact xs:decimal facets, anchored regex pattern, and substitutionGroup',lang:'xml',code:`<xs:simpleType name="MoneyType">
  <xs:restriction base="xs:decimal">
    <xs:minInclusive value="0.01"/>
    <xs:totalDigits value="18"/><xs:fractionDigits value="2"/>
  </xs:restriction>
</xs:simpleType>
<xs:simpleType name="CcyCode">
  <xs:restriction base="xs:string"><xs:pattern value="[A-Z]{3}"/></xs:restriction>
</xs:simpleType>
<xs:element name="Product" type="tns:ProductType" abstract="true"/>
<xs:element name="FxSpot" type="tns:FxSpotType" substitutionGroup="tns:Product"/>`}],
 say:`I model money with xs:decimal plus totalDigits/fractionDigits facets, validate codes with implicitly anchored regex patterns, and use substitutionGroup when schemas need open polymorphism.`},

{id:'xsd-modular',short:'Include vs import',title:`Modular schemas: xs:include, xs:import and XML Catalogs`,
 body:[
  `Enterprise standards like ISO 20022 and FpML split hundreds of types across modular XSD files. Use [[xs:include]] ONLY when the referenced schema shares the exact same [[targetNamespace]] (or has no targetNamespace at all—the "chameleon include" pattern, where included types adopt the caller's namespace). Use [[xs:import]] whenever the referenced schema belongs to a DIFFERENT [[targetNamespace]], specifying the required [[namespace="..."]] attribute and binding a prefix on [[<xs:schema>]] to reference its types.`,
  `Treat [[schemaLocation]] inside [[xs:import]] and inside XML instances ([[xsi:schemaLocation]]) as an untrusted hint, never an outbound HTTP instruction. Production validators MUST bundle every XSD locally and map namespace URIs to local files through an OASIS [[catalog.xml]] or a custom [[LSResourceResolver]], so air-gapped clusters never stall waiting on [[w3.org]] and attackers cannot redirect schema loading.`],
 analogy:`xs:include stitches chapters of the same book together; xs:import cites a book from another library; an XML Catalog is your local shelf copy so you never have to drive across town during a fire drill.`,
 codes:[
  {file:'Instead of: xs:include across namespaces and live remote schema URLs',lang:'xml',code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1">
  <!-- FAILS: common-types.xsd has targetNamespace="urn:common:v1" -->
  <xs:include schemaLocation="https://example.org/schemas/common-types.xsd"/>
</xs:schema>`},
  {file:'Try: xs:import for foreign namespaces + local OASIS XML Catalog',lang:'xml',code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1" xmlns:cmn="urn:common:v1"
           elementFormDefault="qualified">
  <xs:import namespace="urn:common:v1" schemaLocation="common-types.xsd"/>
</xs:schema>
<!-- catalog.xml: <uri name="urn:common:v1" uri="schemas/common-types.xsd"/> -->`}],
 say:`xs:include merges schemas in the same targetNamespace, xs:import brings in types from a different namespace, and an OASIS XML Catalog keeps production schema resolution 100% local and deterministic.`},

{id:'xpath',short:'XPath axes, predicates',title:`XPath 1.0/2.0: axes, predicates and namespace contexts`,
 body:[
  `An XPath location path is a chain of steps of the form [[axis::node-test[predicate]]]. Knowing the full axes beyond shorthand [[/]] ([[child::]]), [[//]] ([[descendant-or-self::]]), [[@]] ([[attribute::]]), and [[..]] ([[parent::]]) unlocks surgical queries: [[following-sibling::]], [[preceding-sibling::]], and [[ancestor::]] navigate tree structure cleanly without brittle indexing. Note that in XPath predicates, positions are 1-based ([[Tx[1]]] is the first transaction) and [[//Tx[1]]] means "every Tx that is the first child of its parent", whereas [[(//Tx)[1]]] means "the single first Tx in the whole document".`,
  `The #1 XPath gotcha is default namespaces: in XPath 1.0, an unprefixed name like [[//Tx]] ALWAYS matches elements in NO namespace, never elements in [[xmlns="urn:pay:v1"]]. Always register a prefix in your [[NamespaceContext]] (e.g., [[p -> urn:pay:v1]]) and query [[//p:Tx[p:Amt > 1000]]]. XPath 2.0/3.1 adds typed sequences, [[for $x in ... return]], [[if (...) then ... else]], regex [[matches()]], and [[default-xpath-namespace]], powering XSD 1.1 assertions and modern XSLT.`],
 analogy:`XPath is SQL for trees: axes choose the direction you walk, predicates are the WHERE clause, and NamespaceContext is the schema qualifier you must bind before the table names resolve.`,
 codes:[
  {file:'Instead of: unprefixed XPath on a default-namespaced document',lang:'log',code:`//Tx[Amt > 1000]/@id
# Document has <Batch xmlns="urn:pay:v1"> -> returns 0 nodes silently!
# Also beware //Tx[1] vs (//Tx)[1] when Tx nodes have different parents.`},
  {file:'Try: bound NamespaceContext prefix + explicit axes and predicates',lang:'log',code:`// NamespaceContext binds p -> "urn:pay:v1"
//p:Tx[xs:decimal(p:Amt) > 1000 and p:Amt/@ccy = 'EUR']/@id
// First Tx in entire document: (//p:Tx)[1]
// Next sibling status node:    p:Amt/following-sibling::p:Status[1]`}],
 say:`Unprefixed names in XPath 1.0 always match the empty namespace, so I bind a prefix via NamespaceContext, watch //x[1] versus (//x)[1], and use axes like following-sibling or ancestor when navigating trees.`},

{id:'xslt-templates',short:'XSLT templates, modes',title:`XSLT templates: declarative push, modes and identity transforms`,
 body:[
  `Idiomatic XSLT is declarative push, not imperative [[xsl:for-each]] loops. You call [[<xsl:apply-templates/>]] and let the processor dispatch each node to the highest-priority matching [[<xsl:template match="...">]] rule. When you need to visit the same XML nodes twice in different formats—for example, once to build a table of contents or header totals and once to render detail rows—attach a [[mode="summary"]] or [[mode="detail"]] attribute so two separate rule sets never collide.`,
  `Watch out for XSLT's silent built-in template rule: if an element has no matching template, the processor automatically descends into its children and copies every text node straight to output. To make surgical edits (such as redacting an [[<Iban>]] or stripping empty nodes while preserving everything else), start with the identity transform template—[[<xsl:mode on-no-match="shallow-copy"/>]] in XSLT 3.0 or the classic [[@*|node()]] copy rule in 1.0/2.0—and add targeted override templates.`],
 analogy:`Declarative templates are CSS selectors that rewrite structure: instead of writing nested for-loops to walk every element, you declare what each pattern becomes and let the engine dispatch.`,
 codes:[
  {file:'Instead of: brittle imperative loops and unguarded unmatched elements',lang:'xml',code:`<xsl:template match="/">
  <Report>
    <xsl:for-each select="/p:Batch/p:Tx">
      <Row><xsl:value-of select="p:Amt"/></Row>
    </xsl:for-each>
    <!-- Hard to extend when new Tx subtypes or nested elements arrive -->
  </Report>
</xsl:template>`},
  {file:'Try: identity transform + surgical override and multi-pass mode',lang:'xml',code:`<xsl:template match="@* | node()">
  <xsl:copy><xsl:apply-templates select="@* | node()"/></xsl:copy>
</xsl:template>
<xsl:template match="p:Iban">
  <p:Iban>REDACTED</p:Iban>
</xsl:template>
<xsl:template match="p:Tx" mode="summary">
  <Item id="{@id}" amt="{p:Amt}"/>
</xsl:template>`}],
 say:`I prefer declarative apply-templates over xsl:for-each, use modes for multi-pass views of the same tree, start surgical edits with an identity transform, and remember XSLT's built-in text-copying rule.`},

{id:'xslt-keys',short:'Keys and grouping',title:`XSLT performance: xsl:key indexes and Muenchian grouping`,
 body:[
  `The classic XSLT performance disaster is running a document-wide search like [[//p:Account[@id = current()/p:AcctId]]] or [[//p:Tx[p:Amt/@ccy = $c]]] inside a loop. On 50,000 rows that executes 2.5 billion node comparisons (O(N^2)) and turns a 1-second job into a 40-minute SLA breach. Declaring [[<xsl:key name="acct-by-id" match="p:Account" use="@id"/>]] tells the processor to build a hash index once in O(N), making every [[key('acct-by-id', p:AcctId)]] lookup O(1).`,
  `In XSLT 1.0 (which lacks native grouping), [[Muenchian grouping]] uses [[xsl:key]] plus [[generate-id()]] to find the first representative of each group in linear time: [[p:Tx[generate-id(.) = generate-id(key('tx-by-ccy', p:Amt/@ccy)[1])]]] selects one node per distinct currency, and [[key('tx-by-ccy', p:Amt/@ccy)]] fetches all members of that group. On XSLT 2.0/3.0 engines (like Saxon), replace Muenchian boilerplate with the much clearer [[<xsl:for-each-group select="p:Tx" group-by="p:Amt/@ccy">]].`],
 analogy:`Without xsl:key you flip through the entire phonebook from page 1 for every name on your list; with xsl:key you build a hash index once and jump straight to each bucket.`,
 codes:[
  {file:'Instead of: O(N^2) preceding-sibling distinct check and full-tree scan',lang:'xml',code:`<xsl:for-each select="//p:Tx[not(p:Amt/@ccy = preceding-sibling::p:Tx/p:Amt/@ccy)]">
  <xsl:variable name="c" select="p:Amt/@ccy"/>
  <Group ccy="{$c}" total="{sum(//p:Tx[p:Amt/@ccy = $c]/p:Amt)}"/>
</xsl:for-each>`},
  {file:'Try: xsl:key + Muenchian grouping in XSLT 1.0 (O(N))',lang:'xml',code:`<xsl:key name="tx-by-ccy" match="p:Tx" use="p:Amt/@ccy"/>
<xsl:template match="p:Batch">
  <Totals>
    <xsl:for-each select="p:Tx[generate-id(.) = generate-id(key('tx-by-ccy', p:Amt/@ccy)[1])]">
      <xsl:variable name="grp" select="key('tx-by-ccy', p:Amt/@ccy)"/>
      <Group ccy="{p:Amt/@ccy}" count="{count($grp)}" total="{sum($grp/p:Amt)}"/>
    </xsl:for-each>
  </Totals>
</xsl:template>`}],
 say:`Never join or group large XML feeds with O(N^2) predicates; index with xsl:key and use Muenchian grouping in XSLT 1.0 or xsl:for-each-group in XSLT 2.0+ to keep transforms linear.`},

{id:'binding',short:'JAXB, Jackson XML',title:`Object-XML binding: JAXB vs Jackson XML and thread safety`,
 body:[
  `When integrating XML into Java services, pick schema-first [[JAXB]] (Jakarta XML Binding, generating classes from XSD via [[xjc]]) for strict enterprise contracts like ISO 20022/FpML where namespaces, attributes, [[xsi:nil]], and exact XSD validation matter. Pick code-first [[jackson-dataformat-xml]] ([[XmlMapper]]) for lighter internal DTOs when you already share Jackson models across JSON and XML—keeping in mind Jackson XML has caveats with mixed text+element content, repeated root-level collections, and complex XSD substitution groups.`,
  `Two production rules for JAXB prevent severe outages. First, [[JAXBContext.newInstance(...)]] is expensive (reflection + dynamic bytecode) and thread-safe, so cache it once as a [[static final]] singleton—creating it per request leaks Metaspace and spikes CPU. Second, [[Marshaller]] and [[Unmarshaller]] are cheap and NOT thread-safe, so allocate them per call or per [[ThreadLocal]]. Use [[XmlAdapter]] to bind [[xs:decimal]] to [[BigDecimal]] and [[xs:dateTime]] to [[java.time.Instant]] cleanly.`],
 analogy:`JAXBContext is the compiled blueprint factory you build once at startup; Marshaller and Unmarshaller are single-use workbenches that each worker thread grabs for its own job.`,
 codes:[
  {file:'Instead of: creating JAXBContext per request or sharing one Unmarshaller',lang:'java',code:`// BUG 1: Metaspace/CPU burn on every call; BUG 2: shared Unmarshaller races!
static Unmarshaller SHARED;
public Tx parse(InputStream in) throws Exception {
    JAXBContext ctx = JAXBContext.newInstance(Tx.class); // slow every request
    return (Tx) SHARED.unmarshal(in);                    // NOT thread-safe
}`},
  {file:'Try: singleton JAXBContext + per-call Unmarshaller + safe XMLStreamReader',lang:'java',code:`private static final JAXBContext CTX = initContext(Tx.class);
public Tx parse(XMLStreamReader reader) throws JAXBException {
    Unmarshaller u = CTX.createUnmarshaller();           // cheap, thread-local
    u.setSchema(COMPILED_SCHEMA);                        // optional XSD check
    return u.unmarshal(reader, Tx.class).getValue();
}`}],
 say:`I use JAXB for strict XSD-driven contracts and Jackson XmlMapper for lightweight DTOs, always caching JAXBContext as a singleton while instantiating Marshaller/Unmarshaller per call over a hardened XMLStreamReader.`},

{id:'dsig-c14n',short:'C14N and XMLDSig',title:`Canonicalization (C14N) and XML Digital Signatures (XMLDSig)`,
 body:[
  `Hashing raw XML bytes breaks the moment an intermediary pretty-prints whitespace inside tags, reorders attributes ([[a="1" b="2"]] vs [[b="2" a="1"]]), expands [[<Amt/>]] to [[<Amt></Amt>]], or changes namespace prefixes. [[Canonical XML]] (C14N) defines a deterministic byte serialization—UTF-8, sorted attributes, expanded empty tags, normalized line endings—so logically identical XML subtrees produce the exact same SHA-256 digest.`,
  `Choose [[Exclusive C14N]] ([[http://www.w3.org/2001/10/xml-exc-c14n#]]) over Inclusive C14N whenever signed XML (like a SAML assertion or payment batch) may be wrapped inside a SOAP or gateway envelope: Exclusive C14N omits unused ancestor namespace declarations so wrapping does not break the digest. Finally, defend against [[XML Signature Wrapping]] (XSW) by verifying that the [[<ds:Reference URI="#id">]] resolved to the exact DOM node your business logic processes—never verify one element and read data from an unsigned sibling with a forged ID.`],
 analogy:`Canonicalization is like ironing and folding a document into one standard layout before photocopying it, so harmless spacing or folder wrappers never alter the fingerprint.`,
 codes:[
  {file:'Instead of: Inclusive C14N on SOAP-wrapped payloads or unchecked Reference URI',lang:'xml',code:`<ds:SignedInfo>
  <!-- Inclusive C14N absorbs outer xmlns:soap from gateways and breaks! -->
  <ds:CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>
  <ds:Reference URI=""> <!-- Unbound reference without checking exact signed node -->
    <ds:DigestMethod Algorithm="http://www.w3.org/2000/09/xmldsig#sha1"/>
  </ds:Reference>
</ds:SignedInfo>`},
  {file:'Try: Exclusive C14N + SHA-256 + enveloped transform bound to exact ID',lang:'xml',code:`<ds:SignedInfo>
  <ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>
  <ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>
  <ds:Reference URI="#batch-9041">
    <ds:Transforms>
      <ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"/>
      <ds:Transform Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/>
    </ds:Transforms>
    <ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/>
    <ds:DigestValue>...</ds:DigestValue>
  </ds:Reference>
</ds:SignedInfo>`}],
 say:`I sign XML with SHA-256 and Exclusive C14N so envelope wrapping preserves digests, and I bind business processing strictly to the verified Reference node to block XML Signature Wrapping.`},

{id:'security-evolution',short:'XXE and versioning',title:`Security hardening (XXE, Billion Laughs) and enterprise schema evolution`,
 body:[
  `Default XML parsers in many runtimes still allow DTD declarations, opening two devastating vulnerabilities before XSD validation even runs. [[XXE]] (XML External Entity) defines [[<!ENTITY x SYSTEM "file:///etc/passwd">]] or [[http://169.254.169.254/...]] to exfiltrate local files or pivot via SSRF. [[Billion Laughs]] (XML Bomb) chains 9 nested internal entities so a 1 KB payload expands exponentially to 3+ GB of RAM. The universal fix is configuring every parser factory (DOM, SAX, StAX, XSLT, SchemaFactory) with [[disallow-doctype-decl=true]], disabling external entities, and setting [[FEATURE_SECURE_PROCESSING]] plus empty [[ACCESS_EXTERNAL_DTD]]/[[ACCESS_EXTERNAL_SCHEMA]].`,
  `For long-lived feeds like ISO 20022 and FpML, plan schema evolution up front. Additive optional fields are backward-compatible only when appended at the end of an [[xs:sequence]] or placed inside a dedicated wrapper containing [[<xs:any namespace="##other" processContents="lax"/>]] (wrapping avoids XSD 1.0's [[Unique Particle Attribution]] [[cos-nonambig]] ambiguity error). Never rename elements, reorder sequences, or tighten facets in place—bump the [[targetNamespace]] URI (e.g., [[pacs.008.001.10]] -> [[pacs.008.001.11]]) for breaking changes.`],
 analogy:`Disabling DOCTYPE locks the mailroom door so envelopes cannot execute instructions on opening; versioned namespaces and wrapped extension slots let new forms arrive without jamming old sorting machines.`,
 codes:[
  {file:'Instead of: default parser factory and raw xs:any after an optional element',lang:'java',code:`DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
// Vulnerable to <!DOCTYPE ... SYSTEM "file:///etc/passwd"> & Billion Laughs!
Document doc = dbf.newDocumentBuilder().parse(untrustedStream);`},
  {file:'Try: hardened parser factory + UPA-safe extension wrapper in XSD',lang:'java',code:`DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
dbf.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
dbf.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
dbf.setFeature("http://xml.org/sax/features/external-general-entities", false);
dbf.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
dbf.setXIncludeAware(false);
dbf.setExpandEntityReferences(false);`}],
 say:`I disable DOCTYPE and external entities on every XML parser factory to kill XXE and Billion Laughs at the gate, and evolve schemas via wrapped ##other wildcards for minor additions and versioned targetNamespace URNs for breaking changes.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Author a well-formed, namespaced ISO 20022-style payment batch`,
 what:`Create our sample payment batch XML using a versioned default namespace and an imported common prefix, and check which namespace URI owns elements versus attributes. Predict what namespace owns the ccy attribute before running the check.`,
 files:[{name:`payment-batch.xml`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<Batch xmlns="urn:pay:v1" xmlns:cmn="urn:common:v1" id="batch-9041">
  <CreatedAt>2026-04-12T08:30:00Z</CreatedAt>
  <CtrlSum>1350.50</CtrlSum>
  <Tx id="T-001">
    <Debtor><Iban>DE89370400440532013000</Iban></Debtor>
    <Payee>Northwind &amp; Co</Payee>
    <Amt ccy="EUR">1000.00</Amt>
    <cmn:Channel>SEPA</cmn:Channel>
  </Tx>
  <Tx id="T-002">
    <Debtor><Bban>GB29NWBK60161331926819</Bban></Debtor>
    <Payee>Contoso Labs</Payee>
    <Amt ccy="EUR">350.50</Amt>
    <cmn:Channel>SEPA</cmn:Channel>
  </Tx>
</Batch>`}],
 hood:`The document is well-formed (single root, escaped ampersand, quoted attributes, UTF-8 prolog). Because xmlns="urn:pay:v1" sets the default namespace, Batch, Tx, Payee, and Amt all belong to urn:pay:v1, while cmn:Channel belongs to urn:common:v1. Crucially, the unprefixed attributes id and ccy belong to NO namespace (empty URI ""), never inheriting the default namespace.`,
 run:{cmd:`$ xmllint --noout payment-batch.xml && python3 inspect_ns.py payment-batch.xml
payment-batch.xml: well-formed OK
Element  {urn:pay:v1}Batch             attr id   -> ns=""
Element  {urn:pay:v1}Tx                attr id   -> ns=""
Element  {urn:pay:v1}Amt               attr ccy  -> ns=""
Element  {urn:common:v1}Channel        text="SEPA"`}},

{title:`Design modular XSD schemas with facets, xs:choice and xs:import`,
 what:`Split shared datatypes into common-types.xsd (urn:common:v1) with strict decimal and regex facets, then import it into payment-batch.xsd (urn:pay:v1) using elementFormDefault="qualified" and an xs:choice between IBAN and BBAN.`,
 files:[{name:`schemas/common-types.xsd`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:common:v1" xmlns:cmn="urn:common:v1"
           elementFormDefault="qualified">
  <xs:simpleType name="MoneyType">
    <xs:restriction base="xs:decimal">
      <xs:minInclusive value="0.01"/>
      <xs:totalDigits value="18"/>
      <xs:fractionDigits value="2"/>
    </xs:restriction>
  </xs:simpleType>
  <xs:simpleType name="CcyCode">
    <xs:restriction base="xs:string">
      <xs:pattern value="[A-Z]{3}"/>
    </xs:restriction>
  </xs:simpleType>
  <xs:element name="Channel">
    <xs:simpleType>
      <xs:restriction base="xs:token">
        <xs:enumeration value="SEPA"/>
        <xs:enumeration value="SWIFT"/>
      </xs:restriction>
    </xs:simpleType>
  </xs:element>
</xs:schema>`},
  {name:`schemas/payment-batch.xsd`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1" xmlns:tns="urn:pay:v1"
           xmlns:cmn="urn:common:v1" elementFormDefault="qualified">
  <xs:import namespace="urn:common:v1" schemaLocation="common-types.xsd"/>
  <xs:element name="Batch" type="tns:BatchType"/>
  <xs:complexType name="BatchType">
    <xs:sequence>
      <xs:element name="CreatedAt" type="xs:dateTime"/>
      <xs:element name="CtrlSum" type="cmn:MoneyType"/>
      <xs:element name="Tx" type="tns:TxType" maxOccurs="unbounded"/>
    </xs:sequence>
    <xs:attribute name="id" type="xs:ID" use="required"/>
  </xs:complexType>
  <xs:complexType name="TxType">
    <xs:sequence>
      <xs:element name="Debtor">
        <xs:complexType>
          <xs:choice>
            <xs:element name="Iban" type="xs:string"/>
            <xs:element name="Bban" type="xs:string"/>
          </xs:choice>
        </xs:complexType>
      </xs:element>
      <xs:element name="Payee" type="xs:string"/>
      <xs:element name="Amt" type="tns:AmountWithCcy"/>
      <xs:element ref="cmn:Channel"/>
    </xs:sequence>
    <xs:attribute name="id" type="xs:string" use="required"/>
  </xs:complexType>
  <xs:complexType name="AmountWithCcy">
    <xs:simpleContent>
      <xs:extension base="cmn:MoneyType">
        <xs:attribute name="ccy" type="cmn:CcyCode" use="required"/>
      </xs:extension>
    </xs:simpleContent>
  </xs:complexType>
</xs:schema>`}],
 hood:`Because common-types.xsd defines urn:common:v1 and payment-batch.xsd defines urn:pay:v1, xs:import (not xs:include) connects them. MoneyType prevents IEEE-754 float drift and rejects more than 2 decimals, while xs:choice forces every Debtor to supply either Iban or Bban—never both and never neither.`,
 run:{cmd:`$ xmllint --noout --schema schemas/payment-batch.xsd payment-batch.xml
payment-batch.xml validates
$ xmllint --noout --schema schemas/payment-batch.xsd bad-3decimals.xml
bad-3decimals.xml:8: element Amt: Schemas validity error : Element '{urn:pay:v1}Amt': '12.345' is not a valid value of the atomic type '{urn:common:v1}MoneyType'.
bad-3decimals.xml fails to validate`}},

{title:`Resolve schemas offline with an XML Catalog and add XSD 1.1 xs:assert`,
 what:`Wire an OASIS catalog.xml so no validator ever hits the network, and add an XSD 1.1 cross-field assertion proving CtrlSum equals the exact sum of every Tx/Amt element.`,
 files:[{name:`catalog.xml`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<catalog xmlns="urn:oasis:names:tc:entity:xmlns:xml:catalog">
  <uri name="urn:pay:v1" uri="schemas/payment-batch-11.xsd"/>
  <uri name="urn:common:v1" uri="schemas/common-types.xsd"/>
  <rewriteSystem
      systemIdStartString="https://schemas.example.org/v1/"
      rewritePrefix="schemas/"/>
</catalog>`},
  {name:`schemas/payment-batch-11.xsd (XSD 1.1 excerpt)`,lang:`xml`,code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           xmlns:vc="http://www.w3.org/2007/XMLSchema-versioning"
           vc:minVersion="1.1"
           targetNamespace="urn:pay:v1" xmlns:tns="urn:pay:v1"
           xmlns:cmn="urn:common:v1" elementFormDefault="qualified">
  <xs:import namespace="urn:common:v1"/>
  <xs:complexType name="BatchType">
    <xs:sequence>
      <xs:element name="CreatedAt" type="xs:dateTime"/>
      <xs:element name="CtrlSum" type="cmn:MoneyType"/>
      <xs:element name="Tx" type="tns:TxType" maxOccurs="unbounded"/>
    </xs:sequence>
    <xs:attribute name="id" type="xs:ID" use="required"/>
    <xs:assert test="tns:CtrlSum eq sum(tns:Tx/tns:Amt)"/>
  </xs:complexType>
</xs:schema>`}],
 hood:`Notice xs:import no longer needs a remote schemaLocation—the XML Catalog maps urn:common:v1 directly to schemas/common-types.xsd with zero outbound sockets. During XSD 1.1 validation, Xerces evaluates the XPath 2.0 xs:assert expression against the typed post-schema-validation infoset, catching mismatched totals that XSD 1.0 cannot express.`,
 run:{cmd:`$ XML_CATALOG_FILES=catalog.xml java -cp xerces-2.12.jar Validate11 payment-batch.xml bad-sum.xml
[catalog] resolved urn:common:v1 -> file:///app/schemas/common-types.xsd (offline)
payment-batch.xml -> VALID (CtrlSum 1350.50 == sum 1350.50)
bad-sum.xml       -> INVALID: cvc-assertion: Assertion evaluation ('tns:CtrlSum eq sum(tns:Tx/tns:Amt)') failed (1350.50 != 1400.50)`}},

{title:`Stream a 500 MB feed in constant memory with StAX + chunked JAXB`,
 what:`Compare a DOM load against a StAX XMLStreamReader loop that pulls one <Tx> subtree at a time and hands it to a JAXB Unmarshaller. Predict the heap delta on a 500 MB batch.`,
 files:[{name:`BatchStreamer.java`,lang:`java`,code:`import jakarta.xml.bind.*;
import javax.xml.stream.*;
import java.io.InputStream;
import java.math.BigDecimal;

public final class BatchStreamer {
    private static final String NS = "urn:pay:v1";
    private static final JAXBContext CTX = initContext();

    public BigDecimal sumStream(InputStream xmlIn) throws Exception {
        XMLInputFactory f = XMLInputFactory.newInstance();
        f.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        f.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        XMLStreamReader r = f.createXMLStreamReader(xmlIn);
        Unmarshaller u = CTX.createUnmarshaller();
        BigDecimal total = BigDecimal.ZERO;
        while (r.hasNext()) {
            if (r.next() == XMLStreamConstants.START_ELEMENT
                    && NS.equals(r.getNamespaceURI()) && "Tx".equals(r.getLocalName())) {
                Tx tx = u.unmarshal(r, Tx.class).getValue();
                total = total.add(tx.getAmt().getValue());
            }
        }
        r.close();
        return total;
    }
    private static JAXBContext initContext() {
        try { return JAXBContext.newInstance(Tx.class); }
        catch (JAXBException e) { throw new ExceptionInInitializerError(e); }
    }
}`}],
 hood:`DOM materializes every element, attribute, text node, and namespace binding as JVM objects (~4x-5x the raw bytes), blowing past a 2 GB container on a 500 MB file. StAX streams forward event-by-event, and JAXB consumes only the current <Tx> subtree before advancing the cursor, leaving old Tx instances immediately eligible for young-gen GC.`,
 run:{cmd:`$ java -Xmx512m BenchParsers eod-batch-500mb.xml
DOM  DocumentBuilder : OutOfMemoryError: Java heap space at 118 MB read
StAX + chunked JAXB  : 1,850,000 Tx processed in 9.4 s | peak heap 46 MB | total=482910440.50`}},

{title:`Query namespaced XML accurately with XPath and NamespaceContext`,
 what:`Run two XPath queries over payment-batch.xml: an unprefixed query (the classic bug) and a namespace-aware query with NamespaceContext plus axes and predicates.`,
 files:[{name:`XPathAudit.java`,lang:`java`,code:`import javax.xml.namespace.NamespaceContext;
import javax.xml.xpath.*;
import org.w3c.dom.*;
import java.util.*;

public final class XPathAudit {
    public static void main(String[] args) throws Exception {
        Document doc = SecureXmlFactory.parseDom("payment-batch.xml");
        XPath xp = XPathFactory.newInstance().newXPath();
        NodeList broken = (NodeList) xp.evaluate("//Tx[Amt > 500]", doc, XPathConstants.NODESET);
        System.out.println("unprefixed //Tx[Amt > 500] matches: " + broken.getLength());

        xp.setNamespaceContext(new MapNamespaceContext(Map.of(
                "p", "urn:pay:v1", "cmn", "urn:common:v1")));
        String expr = "//p:Tx[number(p:Amt) >= 500 and p:Amt/@ccy = 'EUR']/p:Payee";
        NodeList fixed = (NodeList) xp.evaluate(expr, doc, XPathConstants.NODESET);
        for (int i = 0; i < fixed.getLength(); i++) {
            System.out.println("high-value EUR payee: " + fixed.item(i).getTextContent());
        }
        String nextSibling = xp.evaluate("(//p:Amt)[1]/following-sibling::cmn:Channel", doc);
        System.out.println("first Amt following-sibling channel: " + nextSibling);
    }
}`}],
 hood:`In XPath 1.0, unprefixed element names belong strictly to the empty namespace, so //Tx returns 0 nodes on a document using xmlns="urn:pay:v1". Binding p -> urn:pay:v1 and cmn -> urn:common:v1 lets XPath resolve both namespaces cleanly, while (//p:Amt)[1] selects the single first amount before walking the following-sibling:: axis.`,
 run:{cmd:`$ java XPathAudit
unprefixed //Tx[Amt > 500] matches: 0
high-value EUR payee: Northwind & Co
first Amt following-sibling channel: SEPA`}},

{title:`Transform XML with XSLT templates, modes and an identity override`,
 what:`Write a declarative XSLT stylesheet that runs two passes over the same batch—mode="summary" for the header and mode="detail" for rows—plus an identity-override stylesheet that redacts IBANs cleanly.`,
 files:[{name:`reconcile.xsl`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
                xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:p="urn:pay:v1" exclude-result-prefixes="p">
  <xsl:output method="xml" indent="yes"/>
  <xsl:template match="/p:Batch">
    <Reconciliation batchId="{@id}">
      <Summary count="{count(p:Tx)}" ctrlSum="{p:CtrlSum}">
        <xsl:apply-templates select="p:Tx" mode="summary"/>
      </Summary>
      <Details>
        <xsl:apply-templates select="p:Tx" mode="detail"/>
      </Details>
    </Reconciliation>
  </xsl:template>
  <xsl:template match="p:Tx" mode="summary">
    <Ref id="{@id}" ccy="{p:Amt/@ccy}"/>
  </xsl:template>
  <xsl:template match="p:Tx" mode="detail">
    <Row id="{@id}" payee="{p:Payee}" amount="{p:Amt}" ccy="{p:Amt/@ccy}"/>
  </xsl:template>
</xsl:stylesheet>`},
  {name:`redact-iban.xsl`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
                xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:p="urn:pay:v1">
  <xsl:output method="xml" indent="yes"/>
  <xsl:template match="@* | node()">
    <xsl:copy><xsl:apply-templates select="@* | node()"/></xsl:copy>
  </xsl:template>
  <xsl:template match="p:Iban">
    <xsl:copy>MASKED-IBAN</xsl:copy>
  </xsl:template>
</xsl:stylesheet>`}],
 hood:`exclude-result-prefixes="p" keeps unused stylesheet namespace declarations out of the generated <Reconciliation> output. Separating mode="summary" and mode="detail" lets one tree drive two distinct projections without imperative loops, while redact-iban.xsl uses the identity rule to copy every node verbatim except <p:Iban>.`,
 run:{cmd:`$ xsltproc reconcile.xsl payment-batch.xml
<?xml version="1.0"?>
<Reconciliation batchId="batch-9041">
  <Summary count="2" ctrlSum="1350.50">
    <Ref id="T-001" ccy="EUR"/>
    <Ref id="T-002" ccy="EUR"/>
  </Summary>
  <Details>
    <Row id="T-001" payee="Northwind &amp; Co" amount="1000.00" ccy="EUR"/>
    <Row id="T-002" payee="Contoso Labs" amount="350.50" ccy="EUR"/>
  </Details>
</Reconciliation>`}},

{title:`Group 50,000 rows in linear time with xsl:key and Muenchian grouping`,
 what:`Build an XSLT 1.0 stylesheet that indexes transactions by currency using xsl:key and Muenchian grouping, then compare it with XSLT 2.0 xsl:for-each-group.`,
 files:[{name:`group-by-ccy.xsl`,lang:`xml`,code:`<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
                xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:p="urn:pay:v1" exclude-result-prefixes="p">
  <xsl:output method="xml" indent="yes"/>
  <xsl:key name="tx-by-ccy" match="p:Tx" use="p:Amt/@ccy"/>
  <xsl:template match="/p:Batch">
    <CurrencyTotals batchId="{@id}">
      <xsl:for-each select="p:Tx[generate-id(.) = generate-id(key('tx-by-ccy', p:Amt/@ccy)[1])]">
        <xsl:sort select="p:Amt/@ccy"/>
        <xsl:variable name="ccy" select="p:Amt/@ccy"/>
        <xsl:variable name="group" select="key('tx-by-ccy', $ccy)"/>
        <Currency code="{$ccy}" count="{count($group)}" total="{format-number(sum($group/p:Amt), '0.00')}"/>
      </xsl:for-each>
    </CurrencyTotals>
  </xsl:template>
</xsl:stylesheet>`}],
 hood:`The processor builds one hash table mapping each @ccy value to its matching p:Tx nodes in O(N). The predicate generate-id(.) = generate-id(key('tx-by-ccy', p:Amt/@ccy)[1]) evaluates true only for the first node in each bucket, turning an O(N^2) preceding-sibling scan into O(N) runtime. On Saxon (XSLT 2.0/3.0), <xsl:for-each-group select="p:Tx" group-by="p:Amt/@ccy"> achieves the same O(N) speed cleanly.`,
 run:{cmd:`$ time xsltproc group-by-ccy.xsl batch-50k.xml
<CurrencyTotals batchId="batch-50k">
  <Currency code="CHF" count="6100" total="3120400.00"/>
  <Currency code="EUR" count="24900" total="14890210.50"/>
  <Currency code="GBP" count="8200" total="5012880.25"/>
  <Currency code="USD" count="10800" total="7441005.00"/>
</CurrencyTotals>
real 0m0.42s  (naive preceding-sibling stylesheet: 19m14.80s)`}},

{title:`Bind XML cleanly with JAXB annotations, XmlAdapter and singleton JAXBContext`,
 what:`Map <Tx> and <Amt ccy="..."> to Java types using JAXB annotations and an InstantAdapter for ISO-8601 timestamps, verifying exact BigDecimal binding and safe context reuse.`,
 files:[{name:`Tx.java`,lang:`java`,code:`import jakarta.xml.bind.annotation.*;
import jakarta.xml.bind.annotation.adapters.*;
import java.math.BigDecimal;
import java.time.Instant;

@XmlAccessorType(XmlAccessType.FIELD)
public class Tx {
    @XmlAttribute(required = true)
    private String id;
    @XmlElement(name = "Payee", namespace = "urn:pay:v1", required = true)
    private String payee;
    @XmlElement(name = "Amt", namespace = "urn:pay:v1", required = true)
    private Amount amt;
    @XmlElement(name = "Channel", namespace = "urn:common:v1")
    private String channel;
    public Amount getAmt() { return amt; }
    public String getId() { return id; }
    public String getPayee() { return payee; }
}

@XmlAccessorType(XmlAccessType.FIELD)
class Amount {
    @XmlValue private BigDecimal value;
    @XmlAttribute(required = true) private String ccy;
    public BigDecimal getValue() { return value; }
    public String getCcy() { return ccy; }
}`},
  {name:`InstantAdapter.java`,lang:`java`,code:`import jakarta.xml.bind.annotation.adapters.XmlAdapter;
import java.time.Instant;

public final class InstantAdapter extends XmlAdapter<String, Instant> {
    @Override
    public Instant unmarshal(String v) {
        return (v == null || v.isBlank()) ? null : Instant.parse(v.trim());
    }
    @Override
    public String marshal(Instant v) {
        return v == null ? null : v.toString();
    }
}`}],
 hood:`@XmlValue binds element text alongside @XmlAttribute on Amount, matching XSD simpleContent extensions cleanly. BigDecimal preserves exact decimal precision (never float/double), while InstantAdapter bridges xs:dateTime strings to java.time.Instant. Keep one static final JAXBContext per root type set and instantiate Marshaller/Unmarshaller per call.`,
 run:{cmd:`$ java JaxbRoundTrip payment-batch.xml
JAXBContext initialized once in 184 ms (cached singleton)
Unmarshalled Tx[id=T-001, payee=Northwind & Co, amt=1000.00 EUR, channel=SEPA]
Unmarshalled Tx[id=T-002, payee=Contoso Labs, amt=350.50 EUR, channel=SEPA]
10,000 unmarshals reusing singleton JAXBContext: 0.31 s | Metaspace delta: 0 MB`}},

{title:`Sign and verify XML with Exclusive C14N and enveloped XMLDSig`,
 what:`Sign <Batch id="batch-9041"> using Exclusive C14N and RSA-SHA256, then verify that wrapping the batch in a SOAP envelope or reordering attributes still passes while altering one cent fails.`,
 files:[{name:`BatchSigner.java`,lang:`java`,code:`import javax.xml.crypto.dsig.*;
import javax.xml.crypto.dsig.dom.*;
import javax.xml.crypto.dsig.spec.*;
import org.w3c.dom.*;
import java.security.KeyPair;
import java.util.List;

public final class BatchSigner {
    public static void sign(Document doc, KeyPair kp) throws Exception {
        Element root = doc.getDocumentElement();
        root.setIdAttribute("id", true); // register xs:ID for #batch-9041 lookup
        XMLSignatureFactory fac = XMLSignatureFactory.getInstance("DOM");
        List<Transform> transforms = List.of(
                fac.newTransform(Transform.ENVELOPED, (TransformParameterSpec) null),
                fac.newTransform(CanonicalizationMethod.EXCLUSIVE, (TransformParameterSpec) null));
        Reference ref = fac.newReference("#" + root.getAttribute("id"),
                fac.newDigestMethod(DigestMethod.SHA256, null), transforms, null, null);
        SignedInfo si = fac.newSignedInfo(
                fac.newCanonicalizationMethod(CanonicalizationMethod.EXCLUSIVE, (C14NMethodParameterSpec) null),
                fac.newSignatureMethod(SignatureMethod.RSA_SHA256, null), List.of(ref));
        DOMSignContext dsc = new DOMSignContext(kp.getPrivate(), root);
        fac.newXMLSignature(si, null).sign(dsc);
    }
}`}],
 hood:`Calling setIdAttribute("id", true) registers the ID attribute so XMLDSig resolves URI="#batch-9041" safely. Exclusive C14N (xml-exc-c14n#) canonicalizes attributes and empty elements deterministically while ignoring unrelated ancestor namespaces such as xmlns:soap added later by an API gateway. During verification, always confirm the signed Reference element is the exact node passed to business logic.`,
 run:{cmd:`$ java TestXmlSig payment-batch.xml
Signed #batch-9041 with RSA-SHA256 + Exclusive C14N
1) Original signed XML                         -> VALID (digest matches)
2) Wrapped in <soap:Envelope> + reordered attr -> VALID (exc-c14n ignores xmlns:soap)
3) Tampered Amt 1000.00 -> 1000.01             -> INVALID (Reference #batch-9041 digest mismatch)`}},

{title:`Harden parsers against XXE / Billion Laughs and test safe v1->v2 evolution`,
 what:`Build a centralized SecureXmlFactory that disables DOCTYPE and external entities across DOM, SAX, StAX, and SchemaFactory, and validate an additive v1.1 payload carrying a foreign <ext:RiskScore> inside a UPA-safe extension slot.`,
 files:[{name:`SecureXmlFactory.java`,lang:`java`,code:`import javax.xml.XMLConstants;
import javax.xml.parsers.*;
import javax.xml.validation.SchemaFactory;

public final class SecureXmlFactory {
    public static DocumentBuilderFactory secureDom() throws ParserConfigurationException {
        DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
        dbf.setNamespaceAware(true);
        dbf.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        dbf.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        dbf.setFeature("http://xml.org/sax/features/external-general-entities", false);
        dbf.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        dbf.setXIncludeAware(false);
        dbf.setExpandEntityReferences(false);
        return dbf;
    }
    public static SchemaFactory secureSchema() throws Exception {
        SchemaFactory sf = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
        sf.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        sf.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "file");
        return sf;
    }
}`},
  {name:`schemas/payment-batch-ext.xsd (UPA-safe extension slot)`,lang:`xml`,code:`<xs:complexType name="TxType">
  <xs:sequence>
    <xs:element name="Payee" type="xs:string"/>
    <xs:element name="Amt" type="tns:AmountWithCcy"/>
    <xs:element name="Extension" minOccurs="0">
      <xs:complexType>
        <xs:sequence>
          <xs:any namespace="##other" processContents="lax"
                  minOccurs="0" maxOccurs="unbounded"/>
        </xs:sequence>
      </xs:complexType>
    </xs:element>
  </xs:sequence>
</xs:complexType>`}],
 hood:`Setting disallow-doctype-decl rejects both XXE external entity probes and Billion Laughs expansion bombs at byte zero before any entity table is built. Wrapping xs:any namespace="##other" processContents="lax" inside a dedicated <Extension> container avoids XSD 1.0's cos-nonambig (Unique Particle Attribution) error while letting v1 validators gracefully accept additive foreign extensions from newer partners.`,
 run:{cmd:`$ java SecurityAndEvolutionCheck
1) XXE file:///etc/passwd probe      -> BLOCKED (SAXParseException: DOCTYPE is disallowed)
2) Billion Laughs (1 KB -> 3 GB)     -> BLOCKED (SAXParseException: DOCTYPE is disallowed, 0 ms)
3) v1.1 XML with <ext:RiskScore>     -> VALID under v1 XSD (lax wildcard inside <Extension>)`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'xml-q-01',short:`Well-formed vs valid`,q:`A payment XML file has a single root, properly nested tags, and escaped ampersands, but omits a required <CtrlSum> element defined in payment-batch.xsd. How is it classified?`,
 opts:[
  "Well-formed XML, but not valid against the schema",
  "Neither well-formed nor valid, because missing required tags break XML 1.0 syntax",
  "Valid XML, because optional schema elements are inferred automatically by parsers",
  "Not well-formed XML, because any XSD violation immediately triggers a syntax error"
 ],ans:0,
 exp:`Well-formedness checks only XML 1.0 syntax (nesting, single root, escaping, quoted attributes). Schema compliance is a separate check: validity.`},

{id:'xml-q-02',short:`Default namespace attributes`,q:`In <Amt xmlns="urn:pay:v1" ccy="EUR">250.00</Amt>, which namespace URI belongs to the element Amt and which belongs to the attribute ccy?`,
 opts:[
  "Both Amt and ccy belong to urn:pay:v1, because default namespaces apply to attributes too",
  "Amt belongs to urn:pay:v1, while ccy belongs to no namespace",
  "Amt belongs to no namespace until prefixed, while ccy inherits the urn:pay:v1 scope",
  "Both Amt and ccy belong to no namespace, because no prefix was declared on the root"
 ],ans:1,
 exp:`Per the W3C Namespaces in XML spec, default namespace declarations (xmlns="...") apply only to unprefixed elements, never to unprefixed attributes.`},

{id:'xml-q-03',short:`elementFormDefault`,q:`You write an XSD with targetNamespace="urn:pay:v1" and forget to set elementFormDefault. An instance sends <Batch xmlns="urn:pay:v1"><Tx>ok</Tx></Batch> where Tx is locally declared. Why does validation fail?`,
 opts:[
  "XSD prohibits locally declared elements whenever a targetNamespace attribute is present",
  "Default xmlns declarations are disallowed in XSD validation unless every tag is prefixed",
  "elementFormDefault defaults to unqualified, expecting local Tx in no namespace",
  "The validator requires a DTD declaration before checking any locally declared elements"
 ],ans:2,
 exp:`When omitted, elementFormDefault defaults to "unqualified", meaning local child elements must have no namespace. Setting elementFormDefault="qualified" matches default xmlns instances cleanly.`},

{id:'xml-q-04',short:`DOM vs StAX`,q:`A batch service must sum 2 million <Tx> elements from a 600 MB XML file inside a 512 MB container. Which parsing strategy fits best?`,
 opts:[
  "DOM DocumentBuilder.parse() with XPath, since DOM caches nodes in a compact binary index",
  "Load the entire file into a UTF-8 String and split each transaction with a regular expression",
  "Parse with DOM first to validate, then pass the DOM tree into SAX to reclaim memory",
  "StAX XMLStreamReader pulling one <Tx> subtree at a time"
 ],ans:3,
 exp:`DOM expands XML ~4-5x raw size (~2.5-3 GB for 600 MB), causing OOM. StAX streams forward in O(1) memory with clean pull control.`},

{id:'xml-q-05',short:`SAX characters gotcha`,q:`A SAX ContentHandler reads <Payee>Northwind &amp; Co</Payee> and stores new String(ch, start, length) inside characters(), overwriting its field. Why does Payee sometimes save as only " Co"?`,
 opts:[
  "SAX may invoke characters() in multiple chunks for one text node",
  "SAX skips entity references like &amp; unless DOM mode is explicitly turned on",
  "The start offset is always zero, so length truncates text after the first whitespace",
  "SAX invokes endElement() before characters() finishes flushing the underlying buffer"
 ],ans:0,
 exp:`SAX parsers are explicitly allowed to split a single element's text across multiple characters() callbacks (especially around entities or buffer boundaries). Always append into a StringBuilder and read it in endElement().`},

{id:'xml-q-06',short:`xs:choice vs xs:all`,q:`Which XSD compositor models a discriminated union where a <Debtor> must contain EITHER <Iban> OR <Bban>, never both?`,
 opts:[
  "xs:all with minOccurs=\"0\" on both child element declarations",
  "xs:choice containing the <Iban> and <Bban> elements",
  "xs:sequence with maxOccurs=\"1\" on the parent complexType definition",
  "xs:group with mixed=\"true\" enabled on the enclosing complexType"
 ],ans:1,
 exp:`xs:choice enforces that exactly one branch matches (when minOccurs/maxOccurs default to 1). xs:all allows all children in any order, not mutual exclusion.`},

{id:'xml-q-07',short:`XSD money types`,q:`Why do ISO 20022 and FpML define monetary amounts by restricting xs:decimal rather than xs:double?`,
 opts:[
  "xs:double is removed in XSD 1.1 and cannot appear inside any complexType",
  "xs:decimal supports scientific notation exponents required by wire transfers",
  "xs:decimal preserves exact base-10 digits and supports fractionDigits",
  "xs:double cannot be bound to Java numeric classes by JAXB or Jackson XML"
 ],ans:2,
 exp:`xs:double uses binary IEEE-754 floating point, where 0.1 + 0.2 != 0.3, and does not allow totalDigits/fractionDigits facets. xs:decimal is exact base-10.`},

{id:'xml-q-08',short:`XSD 1.1 xs:assert`,q:`Which validation rule requires XSD 1.1 xs:assert (or Schematron) because XSD 1.0 grammar cannot express it?`,
 opts:[
  "Requiring <Ccy> to match the three-letter uppercase pattern [A-Z]{3}",
  "Requiring <Debtor> to provide either <Iban> or <Bban> exclusively",
  "Requiring <Tx> to appear at least once inside a <Batch> element",
  "Checking that <CtrlSum> equals sum(Tx/Amt) across the batch"
 ],ans:3,
 exp:`Patterns, choice, and minOccurs are standard XSD 1.0 features. Co-occurrence and cross-field calculations like CtrlSum = sum(Tx/Amt) require XSD 1.1 xs:assert or Schematron.`},

{id:'xml-q-09',short:`include vs import`,q:`payment-batch.xsd (targetNamespace="urn:pay:v1") needs MoneyType defined in common-types.xsd (targetNamespace="urn:common:v1"). Which directive is valid?`,
 opts:[
  "xs:import with namespace=\"urn:common:v1\"",
  "xs:include with schemaLocation=\"common-types.xsd\" and no namespace attribute",
  "xs:redefine pointing directly at common-types.xsd to merge both namespaces",
  "A DOCTYPE external entity declaration inside the payment-batch.xsd prolog"
 ],ans:0,
 exp:`xs:include only works when the target schema has the same targetNamespace (or none, chameleon include). Different targetNamespaces require xs:import with a matching namespace attribute.`},

{id:'xml-q-10',short:`Substitution group`,q:`Why does FpML use an abstract head element with substitutionGroup rather than a giant xs:choice for trade product types?`,
 opts:[
  "xs:choice is limited to at most eight child branches in XSD 1.0 schemas",
  "New product schemas can plug in members without editing the core schema",
  "Substitution groups skip type validation, making large XML documents parse faster",
  "xs:choice cannot reference elements imported from another targetNamespace"
 ],ans:1,
 exp:`A substitutionGroup gives open polymorphism: downstream modules can declare new concrete elements substituting for the abstract head without modifying the core schema file.`},

{id:'xml-q-11',short:`XPath namespaces`,q:`A document starts with <Batch xmlns="urn:pay:v1"><Tx><Amt>50</Amt></Tx></Batch>. Why does the XPath 1.0 expression //Tx/Amt return 0 nodes?`,
 file:`query.log`,lang:`log`,code:`doc root: <Batch xmlns="urn:pay:v1">
xpath:    //Tx/Amt   --> 0 nodes matched`,
 opts:[
  "The // descendant axis skips elements that are direct children of the root element",
  "XPath 1.0 requires every expression to begin with the document root tag /Batch",
  "Unprefixed names in XPath 1.0 match only elements in no namespace",
  "The xmlns attribute makes <Tx> an attribute node rather than an element node"
 ],ans:2,
 exp:`XPath 1.0 never inherits the XML document's default namespace for unprefixed names. Bind a prefix in NamespaceContext (e.g., p -> urn:pay:v1) and query //p:Tx/p:Amt.`},

{id:'xml-q-12',short:`XPath precedence`,q:`What is the difference between the XPath expressions //p:Tx[1] and (//p:Tx)[1]?`,
 opts:[
  "They are identical; parentheses around location paths are ignored by XPath engines",
  "(//p:Tx)[1] is invalid XPath syntax because predicates cannot follow parentheses",
  "//p:Tx[1] selects the last Tx in document order, while (//p:Tx)[1] selects the first",
  "//p:Tx[1] matches the first Tx under every parent; (//p:Tx)[1] matches one node"
 ],ans:3,
 exp:`In //p:Tx[1], the [1] binds tightly to child::p:Tx, returning every Tx that is its parent's first Tx child. Wrapping (//p:Tx)[1] applies [1] to the combined sequence, returning the single first Tx.`},

{id:'xml-q-13',short:`XSLT built-in rules`,q:`Your XSLT stylesheet has templates for /p:Batch and p:Amt, and calls <xsl:apply-templates/>. Unexpectedly, every <p:Payee> and <p:Iban> text value appears glued together in the output. Why?`,
 opts:[
  "XSLT's built-in default template descends unmatched elements and copies text",
  "xsl:apply-templates automatically switches into plain-text mode when output is unset",
  "The XSLT engine merges all unmatched sibling tags into one CDATA block by default",
  "Missing templates throw silent warnings and fall back to copying the raw input file"
 ],ans:0,
 exp:`XSLT defines built-in template rules that recurse through unmatched elements and emit the text of text nodes. Add an empty template (or select only the nodes you want) to suppress unwanted text.`},

{id:'xml-q-14',short:`Muenchian grouping`,q:`In XSLT 1.0 Muenchian grouping, what does the predicate generate-id(.) = generate-id(key('tx-by-ccy', p:Amt/@ccy)[1]) select?`,
 file:`group.xsl`,lang:`xml`,code:`<xsl:key name="tx-by-ccy" match="p:Tx" use="p:Amt/@ccy"/>
<xsl:for-each select="p:Tx[generate-id(.) = generate-id(key('tx-by-ccy', p:Amt/@ccy)[1])]">`,
 opts:[
  "Every transaction whose currency code appears only once across the entire XML batch",
  "Exactly one first representative p:Tx node per distinct currency value",
  "All transactions sorted alphabetically by their generated identifier attribute",
  "Only transactions whose currency matches the very first Tx in the whole document"
 ],ans:1,
 exp:`key('tx-by-ccy', ccy)[1] returns the first node in that currency's hash bucket. Comparing generate-id(.) against it is true once per distinct group, giving O(N) grouping.`},

{id:'xml-q-15',short:`JAXB concurrency`,q:`Which threading pattern is correct for Jakarta XML Binding (JAXB) in a high-throughput web service?`,
 opts:[
  "Share one static Unmarshaller across all threads and recreate JAXBContext per call",
  "Share both one static JAXBContext and one static Marshaller across all HTTP threads",
  "Cache one singleton JAXBContext and create Unmarshaller/Marshaller per call",
  "Recreate both JAXBContext and Unmarshaller per call so no metadata is ever cached"
 ],ans:2,
 exp:`JAXBContext is heavy to build and thread-safe, so cache it once. Marshaller and Unmarshaller are lightweight and NOT thread-safe, so create them per request or ThreadLocal.`},

{id:'xml-q-16',short:`Exclusive C14N`,q:`A signed <Batch> element is valid on its own, but fails XMLDSig digest verification after a gateway wraps it inside <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">. Why?`,
 opts:[
  "XMLDSig forbids signing any element that is not the direct document root node",
  "SHA-256 digests automatically include the HTTP Content-Length header when wrapped",
  "The gateway changed the XML encoding from UTF-8 to ASCII during SOAP serialization",
  "Inclusive C14N copied xmlns:soap into the digest; Exclusive C14N ignores it"
 ],ans:3,
 exp:`Inclusive C14N inherits in-scope ancestor namespace declarations onto the canonicalized subtree, changing the hashed bytes when wrapped. Exclusive C14N (exc-c14n) omits unused ancestor namespaces.`},

{id:'xml-q-17',short:`XML Signature Wrapping`,q:`How do you defend a SAML or payment service against an XML Signature Wrapping (XSW) attack?`,
 opts:[
  "Process only the exact DOM node referenced and verified by <ds:Reference>",
  "Verify that the document contains at least one valid <ds:Signature> block anywhere",
  "Switch the digest algorithm from SHA-256 to SHA-512 inside <ds:SignedInfo>",
  "Require every element in the XML document to carry an explicit namespace prefix"
 ],ans:0,
 exp:`In XSW, an attacker keeps a genuinely signed element in the document (so global signature verification passes) while injecting a forged unsigned element that XPath/business code reads instead. Always extract business data from the exact verified Reference target.`},

{id:'xml-q-18',short:`XXE & Billion Laughs`,q:`Which single parser setting blocks both XXE external file disclosure and Billion Laughs entity expansion bombs before validation runs?`,
 opts:[
  "Enabling setValidating(true) with a strict XSD schema on DocumentBuilderFactory",
  "Setting disallow-doctype-decl to true on the XML parser factory",
  "Enabling setNamespaceAware(true) so untrusted entities have no valid namespace URI",
  "Enabling setIgnoringComments(true) so entity declarations are stripped as comments"
 ],ans:1,
 exp:`Both XXE and Billion Laughs rely on DTD <!DOCTYPE> declarations processed before XSD validation. Setting disallow-doctype-decl=true rejects any DOCTYPE immediately.`},

{id:'xml-q-19',short:`XML Catalogs`,q:`Why should production XSD validators resolve xs:import URIs through an OASIS XML Catalog or LSResourceResolver?`,
 opts:[
  "XML Catalogs compress XSD files into binary bytecode so validation skips parsing",
  "XSD 1.1 forbids relative file paths inside schemaLocation unless a catalog is present",
  "It maps schema URIs to pinned local files with zero external network calls",
  "It automatically translates XSD 1.0 schemas into XSD 1.1 assertions at startup"
 ],ans:2,
 exp:`Fetching remote schemas at runtime causes outages in air-gapped networks, stalls startup on third-party downtime, and introduces supply-chain/SSRF risk. Local catalogs keep resolution offline and deterministic.`},

{id:'xml-q-20',short:`UPA cos-nonambig`,q:`Why does placing <xs:any namespace="##any" minOccurs="0"/> immediately after an optional <xs:element name="Note" minOccurs="0"/> in an xs:sequence fail XSD compilation with cos-nonambig?`,
 opts:[
  "XSD sequences cannot contain two consecutive elements with minOccurs set to zero",
  "xs:any wildcards are only legal inside xs:choice compositors, never in xs:sequence",
  "An optional element must always carry nillable=\"true\" before any wildcard follows",
  "An incoming <Note> matches both particles, violating Unique Particle Attribution"
 ],ans:3,
 exp:`XSD 1.0's Unique Particle Attribution (UPA) rule requires a deterministic content model: ##any can match <Note> too. Use namespace="##other" or wrap <xs:any> inside a dedicated <Extension> container.`},
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'xml-d-01',title:`The AML XPath rule silently flags zero high-value payments`,
 symptom:`Incoming pacs.008 XML has 14 payments over 10,000 EUR.
XPath evaluation returns NodeList length = 0 with no exception.
Document root: <Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10">`,
 file:`AmlFilter.java`,lang:`java`,code:`XPath xp = XPathFactory.newInstance().newXPath();
// look here: no NamespaceContext registered, unprefixed element names
NodeList hits = (NodeList) xp.evaluate(
    "//CdtTrfTxInf[IntrBkSttlmAmt > 10000]", doc, XPathConstants.NODESET);`,
 opts:[
  "Unprefixed XPath 1.0 names ignore default xmlns; bind a NamespaceContext",
  "XPath 1.0 cannot compare numeric element text with > unless wrapped in xs:decimal()",
  "The // descendant operator stops at depth 2 unless DocumentBuilder enables XInclude",
  "DOM strips default xmlns declarations during parse unless validation is enabled"
 ],ans:0,
 exp:`XPath 1.0 never inherits the document's default namespace. Register a NamespaceContext (e.g., p -> urn:iso:...:pacs.008.001.10) and query //p:CdtTrfTxInf[p:IntrBkSttlmAmt > 10000].`},

{id:'xml-d-02',title:`End-of-day FpML trade job crashes with OutOfMemoryError`,
 symptom:`Container memory limit: 1 GB. Input file: eod-fpml-420mb.xml.
java.lang.OutOfMemoryError: Java heap space
  at org.apache.xerces.dom.DeferredDocumentImpl.createChunk(...)`,
 file:`TradeImporter.java`,lang:`java`,code:`DocumentBuilder db = SecureXmlFactory.secureDom().newDocumentBuilder();
// look here: materializing a 420 MB XML file as an in-memory DOM tree
Document doc = db.parse(new FileInputStream("eod-fpml-420mb.xml"));
NodeList trades = doc.getElementsByTagNameNS(FPML_NS, "trade");`,
 opts:[
  "FileInputStream is unbuffered, which causes Xerces to duplicate every byte ten times",
  "DOM expands XML ~4-5x into heap; stream each <trade> with StAX instead",
  "getElementsByTagNameNS leaks memory unless NodeList.close() is called afterwards",
  "Xerces DeferredDocumentImpl cannot parse XML files larger than 256 megabytes"
 ],ans:1,
 exp:`DOM holds the whole tree (~2 GB for a 420 MB file). Switch to StAX XMLStreamReader pulling one <trade> element at a time (optionally unmarshalling each chunk with JAXB) for O(1) memory.`},

{id:'xml-d-03',title:`XSD rejects valid-looking child elements with unexpected namespace`,
 symptom:`org.xml.sax.SAXParseException: cvc-complex-type.2.4.a:
Invalid content was found starting with element '{"urn:pay:v1":Amt}'.
One of '{Amt}' is expected.`,
 file:`schemas/payment.xsd`,lang:`xml`,code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1" xmlns:tns="urn:pay:v1">
  <!-- look here: elementFormDefault attribute omitted -->
  <xs:element name="Tx">
    <xs:complexType><xs:sequence>
      <xs:element name="Amt" type="xs:decimal"/>
    </xs:sequence></xs:complexType>
  </xs:element>
</xs:schema>`,
 opts:[
  "xs:decimal elements cannot be nested directly inside an anonymous xs:complexType",
  "The XML instance must declare xmlns:tns on every child element individually",
  "elementFormDefault defaults to unqualified, expecting local Amt un-namespaced",
  "targetNamespace URIs must start with http:// rather than urn: for child elements"
 ],ans:2,
 exp:`Notice the error says One of '{Amt}' (no namespace) is expected, whereas the instance sent '{"urn:pay:v1":Amt}'. Add elementFormDefault="qualified" on <xs:schema>.`},

{id:'xml-d-04',title:`Modular schema fails to compile after extracting shared types`,
 symptom:`org.xml.sax.SAXParseException: src-include.2.1:
The targetNamespace of the referenced schema, currently 'urn:common:v1',
must be identical to that of the including schema, currently 'urn:pay:v1'.`,
 file:`schemas/payment-batch.xsd`,lang:`xml`,code:`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="urn:pay:v1" xmlns:cmn="urn:common:v1"
           elementFormDefault="qualified">
  <!-- look here: include used across two different targetNamespaces -->
  <xs:include schemaLocation="common-types.xsd"/>
</xs:schema>`,
 opts:[
  "schemaLocation paths inside xs:include must be absolute file:// URIs in Xerces",
  "Shared types cannot live in a separate XSD file when elementFormDefault is qualified",
  "You must delete targetNamespace from payment-batch.xsd so both files become global",
  "Different targetNamespaces require xs:import with namespace=\"urn:common:v1\""
 ],ans:3,
 exp:`xs:include only combines files in the same targetNamespace (or chameleon schemas with no targetNamespace). Replace xs:include with <xs:import namespace="urn:common:v1" schemaLocation="common-types.xsd"/>.`},

{id:'xml-d-05',title:`XSLT HTML report leaks raw concatenated XML values at the bottom`,
 symptom:`Output HTML contains:
<tr><td>T-001</td><td>1000.00</td></tr>
DE89370400440532013000Northwind & CoSEPA2026-04-12T08:30:00Z`,
 file:`report.xsl`,lang:`xml`,code:`<xsl:template match="/p:Batch">
  <table><xsl:apply-templates/></table> <!-- look here: applies to ALL children -->
</xsl:template>
<xsl:template match="p:Tx">
  <tr><td><xsl:value-of select="@id"/></td><td><xsl:value-of select="p:Amt"/></td></tr>
</xsl:template>`,
 opts:[
  "Unmatched elements hit XSLT's built-in template rule, which copies their text nodes",
  "xsltproc automatically appends unreferenced XML attributes at the end of HTML output",
  "xsl:value-of flushes every sibling element unless disable-output-escaping is enabled",
  "HTML output mode strips tags around unrecognized namespaces instead of skipping them"
 ],ans:0,
 exp:`<xsl:apply-templates/> with no select visits CreatedAt and other children; lacking templates, XSLT's built-in rule copies their text. Use <xsl:apply-templates select="p:Tx"/> or add an empty template for ignored nodes.`},

{id:'xml-d-06',title:`Reconciliation stylesheet slowed from 2 seconds to 45 minutes`,
 symptom:`Batch grew from 500 transactions to 50,000 transactions (100x growth).
Stylesheet runtime grew 1,350x (from 2 s to 45 min) at 100% single-core CPU.`,
 file:`reconcile.xsl`,lang:`xml`,code:`<xsl:for-each select="/p:Batch/p:Tx">
  <xsl:variable name="acct" select="p:AcctId"/>
  <!-- look here: full-document // scan executed inside every Tx iteration -->
  <Row id="{@id}" owner="{//p:Account[@id = $acct]/p:Owner}"/>
</xsl:for-each>`,
 opts:[
  "XSLT variables are recomputed across every thread, causing lock contention at 50k rows",
  "The //p:Account scan runs O(N^2); index accounts once with xsl:key and key()",
  "Attribute value templates like {@id} serialize the entire DOM tree on each row",
  "The XSLT processor ran out of stack space because xsl:for-each uses deep recursion"
 ],ans:1,
 exp:`Evaluating //p:Account[@id = $acct] inside a 50,000-row loop performs billions of node scans. Declare <xsl:key name="acct" match="p:Account" use="@id"/> and replace the lookup with key('acct', $acct)/p:Owner for O(N) runtime.`},

{id:'xml-d-07',title:`Validation error response leaked /etc/passwd from the server`,
 symptom:`POST /api/xml-validate with crafted payload returned HTTP 400:
"Invalid Payee: root:x:0:0:root:/root:/bin/bash..."`,
 file:`XmlValidatorController.java`,lang:`java`,code:`DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
dbf.setNamespaceAware(true);
// look here: DOCTYPE and external entities left at permissive defaults
Document doc = dbf.newDocumentBuilder().parse(req.getInputStream());`,
 opts:[
  "setNamespaceAware(true) enables file:// URI resolution inside XSD pattern facets",
  "The HTTP servlet container automatically evaluates Linux file paths in request bodies",
  "XXE: parser resolved <!ENTITY ... SYSTEM \"file:///etc/passwd\"> before validation",
  "The XSD schema accidentally imported /etc/passwd through a relative schemaLocation"
 ],ans:2,
 exp:`An XML External Entity (XXE) payload declared a DOCTYPE external entity pointing to file:///etc/passwd, and the parser expanded it into <Payee> before validation echoed the error. Disable DOCTYPE with disallow-doctype-decl=true.`},

{id:'xml-d-08',title:`Signed payment batch fails XMLDSig check right after SOAP wrapping`,
 symptom:`Direct POST of signed <Batch id="batch-9041">: Signature VALID.
Same <Batch> forwarded inside <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">:
Reference #batch-9041 digest mismatch!`,
 file:`BatchSigner.java`,lang:`java`,code:`// look here: Inclusive C14N chosen instead of Exclusive C14N
Transform c14n = fac.newTransform(
    CanonicalizationMethod.INCLUSIVE, (TransformParameterSpec) null);
CanonicalizationMethod cm = fac.newCanonicalizationMethod(
    CanonicalizationMethod.INCLUSIVE, (C14NMethodParameterSpec) null);`,
 opts:[
  "SOAP envelopes invalidate all SHA-256 digests unless the signature is detached",
  "Wrapping changes the xs:ID attribute type so #batch-9041 can no longer be found",
  "DOMSignContext strips the soap:Envelope element before computing the signature",
  "Inclusive C14N inherited outer xmlns:soap into the digest; use Exclusive C14N"
 ],ans:3,
 exp:`Inclusive C14N copies all in-scope ancestor namespace declarations onto the canonicalized subtree, changing its digest once wrapped in <soap:Envelope>. Switch to CanonicalizationMethod.EXCLUSIVE (xml-exc-c14n#).`},

{id:'xml-d-09',title:`JAXB service hits 100% CPU and climbs toward Metaspace OOM`,
 symptom:`Under 300 req/s, GC logs show constant Metaspace expansion and class unloading.
Thread dumps show 40 threads stuck in com.sun.xml.bind.v2.runtime.JAXBContextImpl.<init>.`,
 file:`PaymentParser.java`,lang:`java`,code:`public Batch parseBatch(InputStream in) throws Exception {
    // look here: constructing JAXBContext on every single incoming request
    JAXBContext ctx = JAXBContext.newInstance(Batch.class);
    return (Batch) ctx.createUnmarshaller().unmarshal(in);
}`,
 opts:[
  "JAXBContext.newInstance() compiles binding classes per call; cache it as a singleton",
  "Unmarshaller holds an open InputStream leak unless JAXBContext.close() is called",
  "Batch.class lacks Serializable, forcing JAXB to re-parse the XSD from disk every time",
  "JAXB cannot handle more than 50 concurrent requests without synchronized locking"
 ],ans:0,
 exp:`JAXBContext initialization performs heavy reflection and bytecode generation, and is completely thread-safe. Cache one static final JAXBContext and create only the lightweight Unmarshaller per call.`},

{id:'xml-d-10',title:`Adding an optional wildcard broke XSD compilation with cos-nonambig`,
 symptom:`org.xml.sax.SAXParseException: cos-nonambig:
"urn:pay:v1":Note and WC[##any] (or elements from their substitution group)
violate "Unique Particle Attribution".`,
 file:`schemas/tx-v11.xsd`,lang:`xml`,code:`<xs:sequence>
  <xs:element name="Amt" type="cmn:MoneyType"/>
  <xs:element name="Note" type="xs:string" minOccurs="0"/>
  <!-- look here: ##any immediately follows an optional element -->
  <xs:any namespace="##any" processContents="lax" minOccurs="0" maxOccurs="unbounded"/>
</xs:sequence>`,
 opts:[
  "processContents=\"lax\" is forbidden in XSD 1.0 unless xs:assert is also present",
  "An optional <Note> followed by ##any is ambiguous (UPA); use ##other or a wrapper",
  "maxOccurs=\"unbounded\" cannot appear on the last particle of an xs:sequence block",
  "xs:string elements cannot precede any wildcard unless nillable=\"true\" is specified"
 ],ans:1,
 exp:`If <Note> appears, the validator cannot deterministically tell whether it matches the optional Note particle or WC[##any] (Unique Particle Attribution). Use namespace="##other" or wrap <xs:any> inside a dedicated <Extension> element.`}
];
