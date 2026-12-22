/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'authn-vs-authz',short:'AuthN vs AuthZ',title:`Authentication (OIDC) versus Authorization (OAuth 2.0)`,
 body:[
  `OAuth 2.0 is a delegated authorization framework (RFC 6749): it answers "what is this application allowed to do on a user's behalf?" by issuing an [[access_token]] with specific scopes. By itself, OAuth 2.0 does not define a standard way to learn who signed in, when they authenticated, or how strongly they verified their identity.`,
  `OpenID Connect (OIDC) is a thin identity layer built directly on top of OAuth 2.0. Adding the [[openid]] scope tells the Authorization Server to also return a signed [[id_token]] (a JWT carrying [[sub]], [[iss]], [[aud]], [[auth_time]], and [[nonce]]) plus a standard [[/userinfo]] endpoint. Treat OAuth 2.0 as the permission slip for APIs and OIDC as the signed proof of login for the client app.`],
 analogy:`A hotel keycard (OAuth access token) opens room 412 without proving your legal name; your passport (OIDC ID token) proves who you are at check-in, not which doors you may unlock.`,
 codes:[
  {file:'Instead of: treating an OAuth access token as proof of user login',lang:'log',code:`# Client asks for API access only, then guesses identity from an API call
GET /authorize?response_type=code&client_id=web-app&scope=invoices:read
# Bug: no id_token, no auth_time, and no standard sign-in proof`},
  {file:'Try: requesting OIDC for login and OAuth scopes for APIs',lang:'log',code:`# openid requests an ID token for login; invoices:read requests API permission
GET /authorize?response_type=code&client_id=web-app&scope=openid%20profile%20invoices:read
# Result: id_token authenticates the user to web-app; access_token authorizes Billing API`}],
 say:`OAuth 2.0 delegates API authorization through access tokens, while OpenID Connect layers user authentication on top using signed ID tokens.`},

{id:'roles',short:'Four OAuth roles',title:`The four OAuth 2.0 roles and client trust levels`,
 body:[
  `Every OAuth 2.0 interaction separates four distinct roles: the [[Resource Owner]] (usually the end user who owns the data), the [[Client]] (the web, mobile, or backend app requesting access), the [[Authorization Server]] (the Identity Provider that authenticates the user and mints tokens), and the [[Resource Server]] (the API that validates tokens and serves protected resources).`,
  `Clients also split into two trust classes. [[Confidential clients]] run on a trusted backend and can keep a [[client_secret]] or private signing key safe; [[public clients]] run on a user's device (SPAs, mobile apps, CLIs) where any embedded secret can be extracted. Knowing which role and client class you are building determines which grant, token storage, and client authentication method are safe.`],
 analogy:`At a valet stand, you are the Resource Owner, the valet ticket booth is the Authorization Server, the driver is the Client, and the garage gate checking the ticket is the Resource Server.`,
 codes:[
  {file:'Instead of: shipping a confidential client_secret inside a browser bundle',lang:'java',code:`// Running in the user's browser — anyone can read DevTools or the JS bundle
const res = await fetch("https://idp.example.com/token", {
  method: "POST",
  body: new URLSearchParams({ client_id: "spa", client_secret: "prod-secret-99", code })
});`},
  {file:'Try: matching client authentication to client trust level',lang:'log',code:`# Confidential client (BFF or backend service): authenticates at /token with secret or private_key_jwt
client_type: confidential  ->  Authorization Code + PKCE + client_secret (or mTLS)

# Public client (native mobile / CLI): no embedded secret; binds code with PKCE S256
client_type: public        ->  Authorization Code + PKCE (S256), short tokens, rotated refresh`}],
 say:`OAuth separates Resource Owner, Client, Authorization Server, and Resource Server—and never embeds a confidential client secret inside a public client.`},

{id:'auth-code-pkce',short:'Auth Code + PKCE',title:`Authorization Code with PKCE (and why Implicit and ROPC are retired)`,
 body:[
  `[[Authorization Code + PKCE]] (RFC 7636) is the universal interactive login flow in RFC 9700 and OAuth 2.1 for both public and confidential clients. Before redirecting to [[/authorize]], the client creates a random [[code_verifier]] and sends only its SHA-256 hash ([[code_challenge]] with [[code_challenge_method=S256]]). When redeeming the short-lived authorization code at [[POST /token]], the client sends the original [[code_verifier]], proving it is the same party that began the flow.`,
  `Two legacy grants are now deprecated and removed from OAuth 2.1. The [[Implicit]] grant returned access tokens directly in the URL fragment, leaking them into browser history, logs, and referrer headers with no back-channel proof. [[Resource Owner Password Credentials]] (ROPC) forced apps to collect raw user passwords directly, breaking MFA, passkeys, and federated SSO.`],
 analogy:`PKCE is a coat-check claim ticket with a tamper-proof hash: you drop a sealed lockbox code at check-in, and only the person holding the matching secret key can pick up the coat.`,
 codes:[
  {file:'Instead of: Implicit grant putting tokens in the browser URL',lang:'log',code:`GET /authorize?response_type=token&client_id=spa&redirect_uri=https://app.example.com/cb
-> 302 https://app.example.com/cb#access_token=eyJ...   # leaked to history and scripts`},
  {file:'Try: Authorization Code + PKCE (S256) with back-channel exchange',lang:'log',code:`# 1. Front channel sends only the S256 hash
GET /authorize?response_type=code&client_id=web-bff&code_challenge=E9Melh...&code_challenge_method=S256&state=st_9f1a
# 2. Back channel proves possession of the original code_verifier
POST /token  grant_type=authorization_code&code=ac_7d81&code_verifier=dBjftJeZ4CVP...`}],
 say:`I use Authorization Code with PKCE (S256) for every interactive login and never use Implicit or ROPC, which leak tokens or raw passwords and are removed in OAuth 2.1.`},

{id:'client-creds',short:'Client Credentials',title:`Client Credentials for machine-to-machine (M2M) APIs`,
 body:[
  `When a backend service calls another API with no human user involved—such as a nightly billing job, webhook worker, or ETL pipeline—use the [[client_credentials]] grant. The service authenticates directly to [[POST /token]] using its [[client_id]] and [[client_secret]] (or stronger asymmetric [[private_key_jwt]] / mTLS) and asks for only the narrow scopes it requires.`,
  `Because no human is signing in, the Authorization Server returns only an [[access_token]]—never an [[id_token]] and normally no [[refresh_token]]. Cache that token in memory until shortly before [[exp]] (for example, refreshing 60 seconds early) so your service does not hammer the identity provider on every outbound HTTP request.`],
 analogy:`An armored bank truck uses its own company badge at the loading dock rather than borrowing a customer's ATM card and PIN.`,
 codes:[
  {file:'Instead of: faking a user login with ROPC or hardcoding a static API key',lang:'py',code:`# Anti-pattern: shared service-account password sent over ROPC
resp = http.post(TOKEN_URL, data={
    "grant_type": "password", "username": "svc-billing@corp", "password": SVC_PASSWORD
})`},
  {file:'Try: Client Credentials with narrow scopes and in-memory token caching',lang:'py',code:`# M2M grant: authenticate as the workload itself and request minimal scope
resp = http.post(TOKEN_URL, auth=(CLIENT_ID, CLIENT_SECRET), data={
    "grant_type": "client_credentials", "scope": "invoices:export"
})
# Cache access_token until (expires_at - 60s); no id_token or refresh_token needed`}],
 say:`For service-to-service traffic with no human present, I use OAuth 2.0 Client Credentials with least-privilege scopes and cache the short-lived access token until near expiry.`},

{id:'token-types',short:'Three token types',title:`ID Token versus Access Token versus Refresh Token`,
 body:[
  `OAuth 2.0 and OIDC issue three distinct credentials with strict boundaries. An [[ID Token]] is always a JWT minted for the [[client]] ([[aud]] equals [[client_id]]) proving that a user authenticated; it must never be sent to backend APIs. An [[Access Token]] is minted for one or more [[Resource Servers]] ([[aud]] equals the API identifier) and carries delegated [[scope]] claims; it should be short-lived (5 to 15 minutes).`,
  `A [[Refresh Token]] is a longer-lived credential held only by the client and sent exclusively to the Authorization Server's [[/token]] endpoint to mint fresh access tokens when they expire. Treat every token as opaque to parties outside its target audience: clients should not parse access tokens for UI logic, and resource servers must reject ID tokens outright.`],
 analogy:`An ID token is your boarding pass (proves who you are at the gate), an access token is a 15-minute lounge pass (grants entry to one room), and a refresh token is your frequent-flyer card that prints new lounge passes.`,
 codes:[
  {file:'Instead of: forwarding the OIDC ID token to a Resource Server',lang:'log',code:`# Client sends id_token (aud: "web-bff") to Billing API
GET /v1/invoices
Authorization: Bearer <id_token_for_web_bff>   # wrong audience and wrong token type`},
  {file:'Try: keeping each token strictly inside its intended boundary',lang:'log',code:`id_token      -> consumed by Client (aud="web-bff") to establish user identity
access_token  -> sent to Billing API (aud="https://billing.api", typ="at+jwt", scope="invoices:read")
refresh_token -> sent only to Auth Server /token to obtain a fresh access_token`}],
 say:`ID tokens prove authentication to the client, access tokens authorize API calls to a specific resource server, and refresh tokens only ever talk to the authorization server.`},

{id:'jwt-structure',short:'JWT & JWS anatomy',title:`JWT structure: header, payload, and JWS signature`,
 body:[
  `A signed JSON Web Token (JWS, RFC 7515 / RFC 7519) consists of three dot-separated Base64URL segments: [[header.payload.signature]]. The header declares metadata such as [[alg]] (signing algorithm, e.g., [[ES256]] or [[RS256]]), [[typ]] (e.g., [[JWT]] or [[at+jwt]]), and [[kid]] (key identifier). The payload holds JSON claims such as [[iss]], [[sub]], [[aud]], [[exp]], [[iat]], and [[scope]].`,
  `The crucial rule every engineer must internalize: a standard JWS is [[signed, not encrypted]]. Anyone who intercepts the token can Base64URL-decode the header and payload with zero keys. The cryptographic signature only guarantees integrity and issuer authenticity—never put passwords, secrets, or sensitive PII inside a JWS payload unless you wrap it in JSON Web Encryption (JWE) or use an opaque token.`],
 analogy:`A JWS is a postcard with a wax seal: anyone in the mailroom can read the message, but nobody can change a word without breaking the seal.`,
 codes:[
  {file:'Instead of: assuming a signed JWT hides sensitive fields from readers',lang:'json',code:`// Decoded Base64URL payload — visible to any browser extension or proxy log
{"sub": "usr_42", "ssn": "123-45-6789", "db_password": "secret", "exp": 1798000000}`},
  {file:'Try: keeping claims minimal and using JWS for integrity only',lang:'json',code:`// Header:  {"alg": "ES256", "typ": "at+jwt", "kid": "key-2026-02"}
// Payload: {"iss": "https://idp.example.com", "sub": "usr_42", "aud": "billing-api",
//           "scope": "invoices:read", "iat": 1797999100, "exp": 1798000000, "jti": "tok_88"}
// Signature: ECDSA_P256_SHA256(private_key, base64url(header) + "." + base64url(payload))`}],
 say:`A JWS JWT is Base64URL header, payload, and cryptographic signature—it guarantees integrity and provenance, not secrecy, so never put secrets in claims.`},

{id:'jwks-rotation',short:'JWKS & kid rotation',title:`Asymmetric signing, JWKS discovery, and zero-downtime key rotation`,
 body:[
  `Prefer asymmetric signing ([[ES256]], [[RS256]], or [[EdDSA]]) over shared symmetric [[HS256]] in multi-service architectures. Only the Authorization Server holds the private signing key; every Resource Server verifies tokens using public keys published at [[/.well-known/jwks.json]] (discovered via [[/.well-known/openid-configuration]]) and matches each token's header [[kid]] to the corresponding JWK.`,
  `Zero-downtime rotation follows a strict three-phase sequence: (1) generate a new key pair with a fresh [[kid]] and publish its public key alongside the current one in JWKS; (2) after caches warm, switch the Authorization Server to sign new tokens with the new private key; (3) keep the old public key in JWKS until every previously issued token has expired (max TTL plus clock skew), then remove it. Verifiers cache JWKS and do a rate-limited refresh when they see an unknown [[kid]].`],
 analogy:`Changing a building's master lock smoothly means handing out new keys while keeping both old and new cylinders active until every old visitor badge expires.`,
 codes:[
  {file:'Instead of: hardcoding a single public key PEM in every microservice',lang:'yaml',code:`# Hardcoded static key causes immediate 401 outages during any rotation
JWT_PUBLIC_KEY: "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKo..."`},
  {file:'Try: publishing active and retiring keys in JWKS with distinct kid values',lang:'json',code:`{
  "keys": [
    {"kty": "EC", "crv": "P-256", "use": "sig", "alg": "ES256", "kid": "key-2026-02", "x": "...", "y": "..."},
    {"kty": "EC", "crv": "P-256", "use": "sig", "alg": "ES256", "kid": "key-2026-01", "x": "...", "y": "..."}
  ]
}`}],
 say:`I use asymmetric JWT signing with JWKS and kid lookup, rotating keys in three phases—publish new key, switch signer, retire old key after max TTL—with rate-limited cache refresh on unknown kid.`},

{id:'token-validation',short:'Strict validation',title:`Strict token validation: algorithms, claims, state, and nonce`,
 body:[
  `Signature verification alone is never enough. Every Resource Server must explicitly pin allowed algorithms in code (for example [[algorithms=["ES256"]]]), never trusting the token's [[alg]] header to decide how to verify. It must then check [[iss]] (exact expected issuer), [[aud]] (includes this API's identifier), [[exp]] and [[nbf]] (within a small clock skew, e.g., 30 to 60 seconds), and [[typ]] (such as [[at+jwt]] per RFC 9068).`,
  `On the interactive client side, two extra parameters protect the login handshake. [[state]] is an unguessable per-login token bound to the browser session and verified at [[/callback]] to stop login CSRF. [[nonce]] is sent to [[/authorize]] and echoed inside the signed OIDC [[id_token]] so the client can bind that ID token to the exact authentication request and defeat replay attacks.`],
 analogy:`Checking only the signature on a contract without reading the names, dates, or jurisdiction lets someone hand you a genuine signature from an expired lease on a different house.`,
 codes:[
  {file:'Instead of: trusting header alg and skipping aud/iss checks',lang:'py',code:`# Dangerous: lets the untrusted JWT header choose the algorithm and skips aud/iss
hdr = jwt.get_unverified_header(token)
claims = jwt.decode(token, public_key, algorithms=[hdr["alg"]], options={"verify_aud": False})`},
  {file:'Try: pinning allowed algorithms and enforcing every standard claim',lang:'py',code:`claims = jwt.decode(
    token,
    key=jwks_client.get_signing_key(kid),
    algorithms=["ES256"],              # pinned server-side
    issuer="https://idp.example.com",
    audience="https://billing.api",
    leeway=30,                         # tight clock skew for exp and nbf
    options={"require": ["exp", "iat", "iss", "aud", "sub"]},
)`}],
 say:`Never trust the JWT header's alg field; pin allowed algorithms server-side and strictly validate iss, aud, exp, nbf, typ, plus state and nonce during OIDC sign-in.`},

{id:'refresh-rotation',short:'Refresh rotation',title:`Refresh token rotation and reuse detection`,
 body:[
  `Short-lived access tokens limit the damage of a leak, but users still expect long sessions—which is why [[refresh tokens]] exist. A static long-lived refresh token is dangerous: if stolen, an attacker can quietly mint fresh access tokens for weeks alongside the legitimate user without triggering alarms.`,
  `RFC 9700 solves this for public and high-security clients via [[refresh token rotation with reuse detection]]. Every refresh exchange issues a brand-new refresh token in the same [[family_id]] and marks the previous token as spent. If a spent token is ever presented again—either because the attacker reused a stolen token after the client rotated it, or the client tried to use its old token after the attacker rotated it—the Authorization Server rejects the call and immediately revokes the entire token family.`],
 analogy:`It is a tear-off coupon book where every coupon has a serial number: if two people try to redeem coupon #4, the store cancels the entire booklet on the spot.`,
 codes:[
  {file:'Instead of: issuing a reusable 90-day refresh token with no tracking',lang:'log',code:`POST /token  refresh_token=rt_static_90d  ->  200 access_token (same rt_static_90d stays valid)
# If stolen, attacker and user both mint tokens indefinitely without detection`},
  {file:'Try: single-use refresh tokens grouped by family_id with reuse revocation',lang:'log',code:`# Normal refresh: rt_1 -> issues rt_2, marks rt_1 as used
POST /token  refresh_token=rt_1  ->  200 {"access_token":"...", "refresh_token":"rt_2"}
# Replay of spent rt_1 detected -> deny AND revoke entire family (including rt_2)
POST /token  refresh_token=rt_1  ->  400 {"error":"invalid_grant"}  [family fam_44 REVOKED]`}],
 say:`I pair short-lived access tokens with single-use rotated refresh tokens grouped by family_id so any replay of a spent token revokes the whole family immediately.`},

{id:'opaque-vs-jwt',short:'Opaque vs JWT',title:`Opaque reference tokens versus JWTs, introspection, and revocation`,
 body:[
  `An [[access token]] does not have to be a JWT. A self-contained [[JWT]] lets Resource Servers verify requests locally via cached JWKS with zero network hops, but it cannot be revoked immediately without adding shared state (like a short deny-list) and it exposes its claims to any party holding the token.`,
  `An [[opaque (reference) token]] is a high-entropy random string that points to server-side token metadata at the Authorization Server. Resource Servers validate it via [[RFC 7662 Token Introspection]] ([[POST /introspect]] returning [[{"active": true, "sub": ..., "scope": ...}]]) and clients or admins invalidate it instantly via [[RFC 7009 Token Revocation]] ([[POST /revoke]]). Many teams combine both: opaque tokens on the public internet edge, exchanged at an API gateway for short-lived internal JWTs (the phantom token pattern).`],
 analogy:`A JWT is cash with an expiry date—fast to accept without calling the bank, hard to cancel once handed out. An opaque token is a debit card—each swipe checks the bank, so freezing the card works in milliseconds.`,
 codes:[
  {file:'Instead of: long-lived stateless JWTs where instant logout is required',lang:'log',code:`# 24-hour stateless JWT: employee suspended at 09:05 still has API access until tomorrow
Authorization: Bearer eyJ... (exp = now + 86400s)   # no server check, no instant cut-off`},
  {file:'Try: opaque tokens with RFC 7662 introspection and RFC 7009 revocation',lang:'log',code:`# Instant cut-off on logout or account compromise
POST /revoke      token=op_9f83a1...                 ->  200 OK
POST /introspect  token=op_9f83a1...                 ->  200 {"active": false}`}],
 say:`JWTs trade instant revocation for low-latency local verification; opaque tokens with RFC 7662 introspection and RFC 7009 revocation give instant cut-off and hide internal claims at the cost of a lookup.`},

{id:'bff-spa',short:'BFF for SPAs',title:`The Backend-for-Frontend (BFF) pattern for browser SPAs`,
 body:[
  `Single-page applications run inside an untrusted browser environment alongside third-party scripts and complex dependency trees. Storing OAuth access or refresh tokens in [[localStorage]] or [[sessionStorage]] means a single cross-site scripting (XSS) bug lets an attacker exfiltrate the tokens and call your APIs from anywhere on the internet.`,
  `The [[Backend-for-Frontend (BFF)]] pattern moves the OAuth confidential client onto a small same-origin server behind your frontend. The BFF performs Authorization Code + PKCE, holds tokens in server-side session storage, and issues the browser only an [[HttpOnly; Secure; SameSite=Lax]] session cookie. JavaScript cannot read [[HttpOnly]] cookies, and for state-changing routes you add CSRF protection (such as [[SameSite]] plus a custom header or anti-CSRF token).`],
 analogy:`Instead of leaving the vault key under the shop counter where any customer can grab it, the BFF keeps the key in a locked back office and hands the browser a non-transferable wristband.`,
 codes:[
  {file:'Instead of: saving bearer tokens in browser localStorage',lang:'java',code:`// Any XSS payload on the origin can read and exfiltrate both tokens
localStorage.setItem("access_token", tokens.access_token);
localStorage.setItem("refresh_token", tokens.refresh_token);`},
  {file:'Try: storing tokens server-side in a BFF with an HttpOnly session cookie',lang:'log',code:`# BFF completes /callback server-side and stores tokens in Redis
Set-Cookie: sid=sess_8a4e91; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600
# Browser calls /api/invoices with cookie; BFF injects Authorization: Bearer <access_token>`}],
 say:`For browser SPAs, I prefer the BFF pattern so tokens live server-side behind HttpOnly, Secure, SameSite cookies rather than in XSS-readable localStorage.`},

{id:'vulns',short:'Common flaws',title:`Common OAuth and JWT flaws: open redirects, alg confusion, and token mix-ups`,
 body:[
  `Most real-world OAuth and JWT breaches come from a small set of recurring implementation mistakes rather than broken math. Loose [[redirect_uri]] validation (wildcards, prefix matching, or unnormalized path traversal) turns the Authorization Server into an open redirector that leaks authorization codes to attacker-controlled URLs; RFC 9700 requires exact string equality against pre-registered URIs.`,
  `On the JWT side, [[alg=none]] bugs accept unsigned tokens when libraries allow unsecured algorithms, and [[algorithm confusion]] (RS256 to HS256) tricks a verifier into using a public RSA/EC key as an HMAC secret when the verifier trusts the token's [[alg]] header. Finally, [[token confusion]] happens when an API forgets to validate [[aud]] and [[typ]], allowing an OIDC ID token or an access token from a lower-privilege service to authenticate privileged calls.`],
 analogy:`Even a bank vault fails if the guard lets anyone swap the lock type on the door, ignores which branch the key was cut for, or mails the key to any address starting with the bank's street name.`,
 codes:[
  {file:'Instead of: prefix matching redirect_uri and accepting unpinned JWT algorithms',lang:'py',code:`# Three classic bugs: prefix redirect check, no alg pinning, and missing aud check
if redirect_uri.startswith(client.registered_uri): ...          # open redirect bypass
claims = jwt.decode(tok, PUB_KEY, options={"verify_aud": False}) # alg & audience confusion`},
  {file:'Try: exact redirect_uri equality, pinned algorithms, and strict typ/aud checks',lang:'py',code:`if redirect_uri not in client.exact_redirect_uris:
    raise OAuthError("invalid_redirect_uri")
claims = jwt.decode(tok, key, algorithms=["ES256"], issuer=ISS, audience="billing-api")
if jwt.get_unverified_header(tok).get("typ") != "at+jwt":
    raise AuthError("invalid_token_type")`}],
 say:`I guard against the big three OAuth/JWT flaws with exact redirect_uri matching, server-side algorithm pinning, and strict aud plus typ validation on every resource server.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Generate a PKCE verifier, S256 challenge, state, and authorize URL`,
 what:`Build the front-channel start of an Authorization Code + PKCE + OIDC login: generate high-entropy code_verifier, state, and nonce values, derive the Base64URL SHA-256 code_challenge, store them in a server-side login session, and render the /authorize redirect URL. Predict why only the hash travels on the browser URL.`,
 files:[{name:`pkce_auth_url.py`,lang:`py`,code:`import base64, hashlib, secrets
from urllib.parse import urlencode

def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

def start_login(client_id: str, redirect_uri: str) -> tuple[dict, str]:
    verifier = b64url(secrets.token_bytes(32))
    challenge = b64url(hashlib.sha256(verifier.encode("ascii")).digest())
    state = b64url(secrets.token_bytes(16))
    nonce = b64url(secrets.token_bytes(16))
    session = {"code_verifier": verifier, "state": state, "nonce": nonce}
    params = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": "openid profile invoices:read",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    url = "https://idp.example.com/authorize?" + urlencode(params)
    return session, url

sess, auth_url = start_login("web-bff", "https://app.example.com/auth/callback")
print("verifier len:", len(sess["code_verifier"]), "| state:", sess["state"][:10] + "...")
print("authorize URL:", auth_url)`}],
 hood:`secrets.token_bytes(32) yields 256 bits of cryptographic entropy (43 Base64URL characters, meeting RFC 7636's 43-to-128 character requirement). Only the one-way SHA-256 digest (code_challenge) enters the browser redirect URL, while code_verifier, state, and nonce remain sealed in the BFF's server-side login session for callback verification.`,
 run:{cmd:`$ python3 pkce_auth_url.py
verifier len: 43 | state: 8vK3pQ9mTz...
authorize URL: https://idp.example.com/authorize?response_type=code&client_id=web-bff&redirect_uri=https%3A%2F%2Fapp.example.com%2Fauth%2Fcallback&scope=openid+profile+invoices%3Aread&state=8vK3pQ9mTz1aB4cD6eF8gH&nonce=nQ2wE4rT6yU8iO0pA2sD4f&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256`}},

{title:`Exchange the authorization code and enforce PKCE on the Authorization Server`,
 what:`Implement the server-side /token authorization_code handler: enforce exact redirect_uri equality, single-use authorization codes, and constant-time SHA-256 verification of code_verifier against the stored code_challenge. Test a forged verifier, a legitimate exchange, and a replay of the spent code.`,
 files:[{name:`token_exchange.py`,lang:`py`,code:`import base64, hashlib, hmac, time

CODES = {}
REVOKED_FAMILIES = set()

def sha256_b64url(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")

def exchange_code(code: str, client_id: str, redirect_uri: str, verifier: str) -> dict:
    rec = CODES.get(code)
    if not rec or rec["expires_at"] < time.time():
        return {"status": 400, "error": "invalid_grant", "detail": "unknown or expired code"}
    if rec["used"]:
        REVOKED_FAMILIES.add(rec["family_id"])
        return {"status": 400, "error": "invalid_grant", "detail": "code replayed; family revoked"}
    if rec["client_id"] != client_id or rec["redirect_uri"] != redirect_uri:
        return {"status": 400, "error": "invalid_grant", "detail": "client or redirect mismatch"}
    computed = sha256_b64url(verifier)
    if not hmac.compare_digest(computed, rec["code_challenge"]):
        return {"status": 400, "error": "invalid_grant", "detail": "pkce verification failed"}
    rec["used"] = True
    return {"status": 200, "id_token": "eyJ.id.sig", "access_token": "eyJ.at.sig", "refresh_token": "rt_01"}

real_v = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
CODES["ac_7d81"] = {
    "client_id": "web-bff", "redirect_uri": "https://app.example.com/auth/callback",
    "code_challenge": sha256_b64url(real_v), "expires_at": time.time() + 60,
    "used": False, "family_id": "fam_44",
}
print("1. Wrong verifier:", exchange_code("ac_7d81", "web-bff", "https://app.example.com/auth/callback", "guessed-verifier"))
print("2. Valid exchange:", exchange_code("ac_7d81", "web-bff", "https://app.example.com/auth/callback", real_v))
print("3. Code replay:   ", exchange_code("ac_7d81", "web-bff", "https://app.example.com/auth/callback", real_v))
print("Revoked families: ", REVOKED_FAMILIES)`}],
 hood:`Using hmac.compare_digest prevents timing side channels when checking the computed S256 challenge. Marking the code used on its first successful redemption—and revoking the associated token family if the code is ever replayed—implements RFC 6749 section 4.1.2's replay containment rule.`,
 run:{cmd:`$ python3 token_exchange.py
1. Wrong verifier: {'status': 400, 'error': 'invalid_grant', 'detail': 'pkce verification failed'}
2. Valid exchange: {'status': 200, 'id_token': 'eyJ.id.sig', 'access_token': 'eyJ.at.sig', 'refresh_token': 'rt_01'}
3. Code replay:    {'status': 400, 'error': 'invalid_grant', 'detail': 'code replayed; family revoked'}
Revoked families:  {'fam_44'}`}},

{title:`Acquire and cache a Client Credentials token for a backend worker`,
 what:`Write an M2M token client for a nightly invoice export daemon using grant_type=client_credentials with a narrow scope. Cache the short-lived access token in memory with a 60-second safety margin and verify how many token-endpoint calls are needed across repeated API requests.`,
 files:[{name:`m2m_client.py`,lang:`py`,code:`import time

class M2MTokenClient:
    def __init__(self, client_id: str, client_secret: str, scope: str, skew_sec: int = 60):
        self.client_id = client_id
        self.client_secret = client_secret
        self.scope = scope
        self.skew_sec = skew_sec
        self._token = None
        self._expires_at = 0.0
        self.token_requests = 0

    def _request_new_token(self, now: float) -> dict:
        self.token_requests += 1
        return {
            "token_type": "Bearer",
            "access_token": "eyJ.m2m_tok_%d.sig" % self.token_requests,
            "expires_in": 900,
            "scope": self.scope,
        }

    def get_access_token(self, now: float | None = None) -> str:
        now = time.time() if now is None else now
        if self._token and now < (self._expires_at - self.skew_sec):
            return self._token
        resp = self._request_new_token(now)
        self._token = resp["access_token"]
        self._expires_at = now + resp["expires_in"]
        return self._token

client = M2MTokenClient("svc-invoice-sync", "s3cr3t", "invoices:export")
t0 = 1_798_000_000.0
tokens_used = {client.get_access_token(t0 + i) for i in range(500)}
after_skew = client.get_access_token(t0 + 845)
print("500 calls in 500s -> token requests:", client.token_requests - 1, "| distinct tokens:", len(tokens_used))
print("Call at t+845s (within 60s of 900s exp) -> refreshed token:", after_skew, "| total requests:", client.token_requests)`}],
 hood:`The Client Credentials response contains only access_token, token_type, expires_in, and scope—no id_token (no human logged in) and no refresh_token (the daemon already holds client credentials). Subtracting a 60-second skew margin avoids race conditions where a cached token expires in transit between the worker and the Billing API.`,
 run:{cmd:`$ python3 m2m_client.py
500 calls in 500s -> token requests: 1 | distinct tokens: 1
Call at t+845s (within 60s of 900s exp) -> refreshed token: eyJ.m2m_tok_2.sig | total requests: 2`}},

{title:`Sign an asymmetric ES256 JWT and inspect why signed is not encrypted`,
 what:`Construct a standards-compliant RFC 9068 access token (typ=at+jwt, alg=ES256, kid=key-2026-02), sign it with an ECDSA P-256 private key, decode the Base64URL payload without any key to prove readability, and confirm that editing one character in the payload breaks signature verification.`,
 files:[{name:`jwt_sign.py`,lang:`py`,code:`import base64, json, time
import jwt
from cryptography.hazmat.primitives.asymmetric import ec

private_key = ec.generate_private_key(ec.SECP256R1())
public_key = private_key.public_key()
now = int(time.time())
headers = {"alg": "ES256", "typ": "at+jwt", "kid": "key-2026-02"}
payload = {
    "iss": "https://idp.example.com",
    "sub": "usr_42",
    "aud": "https://billing.api",
    "scope": "invoices:read",
    "iat": now,
    "nbf": now,
    "exp": now + 900,
    "jti": "tok_88a1",
}
token = jwt.encode(payload, private_key, algorithm="ES256", headers=headers)
h_b64, p_b64, s_b64 = token.split(".")
decoded_without_key = json.loads(base64.urlsafe_b64decode(p_b64 + "=" * (-len(p_b64) % 4)))
print("Readable with ZERO keys:", decoded_without_key["sub"], decoded_without_key["scope"])

tampered_payload = dict(decoded_without_key, scope="invoices:read admin:all")
tampered_b64 = base64.urlsafe_b64encode(json.dumps(tampered_payload).encode()).rstrip(b"=").decode()
tampered_token = "%s.%s.%s" % (h_b64, tampered_b64, s_b64)
try:
    jwt.decode(tampered_token, public_key, algorithms=["ES256"], audience="https://billing.api")
except jwt.InvalidSignatureError as err:
    print("Tampered token rejected:", err)`}],
 hood:`Every JWS is simply Base64URL(header) + "." + Base64URL(payload) + "." + Base64URL(signature). Any observer can decode the claims in one line without keys, so secrets never belong in JWT payloads; meanwhile, changing even one scope character invalidates the ECDSA signature computed over header.payload.`,
 run:{cmd:`$ python3 jwt_sign.py
Readable with ZERO keys: usr_42 invoices:read
Tampered token rejected: Signature verification failed`}},

{title:`Publish a JWKS key set and rotate signing keys with zero downtime`,
 what:`Simulate a JWKS-backed key store during a live rotation from key-2026-01 to key-2026-02. Verify that an in-flight token signed by key-2026-01 keeps passing while a brand-new token signed by key-2026-02 triggers a single rate-limited JWKS cache refresh and also passes.`,
 files:[{name:`jwks_rotator.py`,lang:`py`,code:`import time, jwt
from cryptography.hazmat.primitives.asymmetric import ec

k1_priv = ec.generate_private_key(ec.SECP256R1())
k2_priv = ec.generate_private_key(ec.SECP256R1())
JWKS_ENDPOINT = {"key-2026-01": k1_priv.public_key()}

class JwksCache:
    def __init__(self, min_refresh_sec: int = 30):
        self.keys = {}
        self.last_fetch = 0.0
        self.min_refresh_sec = min_refresh_sec
        self.fetches = 0

    def get_key(self, kid: str, now: float):
        if kid in self.keys:
            return self.keys[kid]
        if now - self.last_fetch >= self.min_refresh_sec:
            self.keys = dict(JWKS_ENDPOINT)
            self.last_fetch = now
            self.fetches += 1
        if kid not in self.keys:
            raise KeyError("unknown kid: " + kid)
        return self.keys[kid]

cache = JwksCache(min_refresh_sec=30)
now = int(time.time())
tok_old = jwt.encode({"sub": "usr_1", "exp": now + 900}, k1_priv, algorithm="ES256", headers={"kid": "key-2026-01"})
print("Verify old token:", jwt.decode(tok_old, cache.get_key("key-2026-01", now), algorithms=["ES256"])["sub"])

JWKS_ENDPOINT["key-2026-02"] = k2_priv.public_key()   # Phase 1: publish new public key alongside old
tok_new = jwt.encode({"sub": "usr_2", "exp": now + 900}, k2_priv, algorithm="ES256", headers={"kid": "key-2026-02"})
print("Verify new token after rotation:", jwt.decode(tok_new, cache.get_key("key-2026-02", now + 40), algorithms=["ES256"])["sub"])
print("Old token still valid during overlap:", jwt.decode(tok_old, cache.get_key("key-2026-01", now + 41), algorithms=["ES256"])["sub"])
print("Total JWKS fetches:", cache.fetches)`}],
 hood:`Rate-limiting cache refreshes on unknown kid prevents an attacker from flooding the IdP's JWKS endpoint by sending random bogus kid headers. Keeping key-2026-01 published until max token TTL expires ensures zero 401 errors while clients transition to key-2026-02.`,
 run:{cmd:`$ python3 jwks_rotator.py
Verify old token: usr_1
Verify new token after rotation: usr_2
Old token still valid during overlap: usr_1
Total JWKS fetches: 2`}},

{title:`Enforce strict JWT validation on a Resource Server`,
 what:`Build the Resource Server verification middleware that pins ES256, checks typ=at+jwt, iss, aud, exp, nbf, and required scope. Run four tokens through it—valid access token, alg=none unsigned token, OIDC ID token (aud=web-bff), and expired access token—and inspect the outcomes.`,
 files:[{name:`resource_verifier.py`,lang:`py`,code:`import base64, json, time, jwt
from cryptography.hazmat.primitives.asymmetric import ec

priv = ec.generate_private_key(ec.SECP256R1())
pub = priv.public_key()
ISSUER = "https://idp.example.com"
API_AUD = "https://billing.api"

def verify_bearer(token: str, required_scope: str) -> tuple[int, str]:
    try:
        hdr = jwt.get_unverified_header(token)
        if hdr.get("alg") != "ES256" or hdr.get("typ") != "at+jwt":
            return 401, "WWW-Authenticate: Bearer error=invalid_token (bad alg or typ)"
        claims = jwt.decode(
            token, pub, algorithms=["ES256"],
            issuer=ISSUER, audience=API_AUD, leeway=30,
            options={"require": ["iss", "sub", "aud", "exp", "nbf"]},
        )
    except jwt.PyJWTError as err:
        return 401, "WWW-Authenticate: Bearer error=invalid_token (%s)" % err
    scopes = claims.get("scope", "").split()
    if required_scope not in scopes:
        return 403, "insufficient_scope: need " + required_scope
    return 200, "ok sub=%s" % claims["sub"]

now = int(time.time())
valid_at = jwt.encode({"iss": ISSUER, "sub": "u1", "aud": API_AUD, "scope": "invoices:read", "nbf": now, "exp": now + 600}, priv, algorithm="ES256", headers={"typ": "at+jwt"})
id_tok = jwt.encode({"iss": ISSUER, "sub": "u1", "aud": "web-bff", "nbf": now, "exp": now + 600}, priv, algorithm="ES256", headers={"typ": "JWT"})
expired_at = jwt.encode({"iss": ISSUER, "sub": "u1", "aud": API_AUD, "scope": "invoices:read", "nbf": now - 900, "exp": now - 120}, priv, algorithm="ES256", headers={"typ": "at+jwt"})
alg_none = base64.urlsafe_b64encode(b'{"alg":"none","typ":"at+jwt"}').rstrip(b"=").decode() + "." + base64.urlsafe_b64encode(b'{"sub":"admin"}').rstrip(b"=").decode() + "."
for label, tok in [("valid access_token", valid_at), ("alg=none token", alg_none), ("OIDC id_token", id_tok), ("expired token", expired_at)]:
    print("%-20s -> %s" % (label, verify_bearer(tok, "invoices:read")))`}],
 hood:`Pinning algorithms=["ES256"] and checking typ=="at+jwt" stops both unsigned alg=none tokens and OIDC ID tokens before signature or scope checks can be misled. Validating iss, aud, nbf, and exp enforces exact issuer, target service, and time window, returning 401 for bad credentials and 403 when a valid token lacks the required scope.`,
 run:{cmd:`$ python3 resource_verifier.py
valid access_token   -> (200, 'ok sub=u1')
alg=none token       -> (401, 'WWW-Authenticate: Bearer error=invalid_token (bad alg or typ)')
OIDC id_token        -> (401, 'WWW-Authenticate: Bearer error=invalid_token (bad alg or typ)')
expired token        -> (401, 'WWW-Authenticate: Bearer error=invalid_token (Signature has expired)')`}},

{title:`Implement refresh token rotation and family-wide reuse detection`,
 what:`Build the Authorization Server's refresh-token store with family_id tracking. Walk through a theft scenario: an attacker steals rt_1 and rotates it to rt_2; when the legitimate BFF later tries to refresh with rt_1, the server detects reuse and revokes the entire family—killing rt_2 as well.`,
 files:[{name:`refresh_family.py`,lang:`py`,code:`import secrets

FAMILIES = {"fam_44": {"active": True, "sub": "usr_42"}}
TOKENS = {"rt_1": {"family": "fam_44", "used": False}}

def rotate_refresh(token_id: str) -> dict:
    rec = TOKENS.get(token_id)
    if not rec:
        return {"status": 400, "error": "invalid_grant", "detail": "unknown refresh token"}
    fam = FAMILIES[rec["family"]]
    if not fam["active"]:
        return {"status": 400, "error": "invalid_grant", "detail": "token family already revoked"}
    if rec["used"]:
        fam["active"] = False
        return {"status": 400, "error": "invalid_grant", "detail": "reuse detected; family revoked"}
    rec["used"] = True
    new_rt = "rt_" + secrets.token_hex(4)
    TOKENS[new_rt] = {"family": rec["family"], "used": False}
    return {"status": 200, "access_token": "eyJ.fresh.sig", "refresh_token": new_rt}

attacker_res = rotate_refresh("rt_1")
print("1. Attacker rotates stolen rt_1:", attacker_res)
bff_res = rotate_refresh("rt_1")
print("2. Legitimate BFF replays rt_1: ", bff_res)
attacker_next = rotate_refresh(attacker_res["refresh_token"])
print("3. Attacker uses rotated token: ", attacker_next)`}],
 hood:`Because refresh tokens are single-use, only one party can cleanly advance the chain. The moment the second party presents an already-spent token, the server knows the chain diverged and flips fam["active"] = False, cutting off both the attacker's newly minted refresh token and every future refresh in that login session.`,
 run:{cmd:`$ python3 refresh_family.py
1. Attacker rotates stolen rt_1: {'status': 200, 'access_token': 'eyJ.fresh.sig', 'refresh_token': 'rt_9a4c1e2b'}
2. Legitimate BFF replays rt_1:  {'status': 400, 'error': 'invalid_grant', 'detail': 'reuse detected; family revoked'}
3. Attacker uses rotated token:  {'status': 400, 'error': 'invalid_grant', 'detail': 'token family already revoked'}`}},

{title:`Validate opaque tokens with RFC 7662 Introspection and revoke via RFC 7009`,
 what:`Issue a random high-entropy opaque reference token backed by server state, let the Resource Server introspect it, then invoke POST /revoke when an employee is offboarded and observe immediate cut-off on the next introspection call.`,
 files:[{name:`opaque_introspect.py`,lang:`py`,code:`import hashlib, secrets, time

STORE = {}

def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("ascii")).hexdigest()

def issue_opaque(sub: str, aud: str, scope: str, ttl: int = 900) -> str:
    raw = "op_" + secrets.token_urlsafe(32)
    STORE[hash_token(raw)] = {
        "active": True, "sub": sub, "aud": aud,
        "scope": scope, "exp": int(time.time()) + ttl,
    }
    return raw

def introspect(raw: str) -> dict:
    rec = STORE.get(hash_token(raw))
    if not rec or not rec["active"] or rec["exp"] <= int(time.time()):
        return {"active": False}
    return dict(rec)

def revoke(raw: str) -> int:
    rec = STORE.get(hash_token(raw))
    if rec:
        rec["active"] = False
    return 200

tok = issue_opaque("usr_42", "https://billing.api", "invoices:read")
print("Opaque token sample (no claims inside):", tok[:18] + "...")
print("Before revoke -> /introspect:", introspect(tok))
print("POST /revoke status:", revoke(tok))
print("After revoke  -> /introspect:", introspect(tok))`}],
 hood:`Storing only SHA-256 hashes of opaque tokens protects live sessions even if the token database is leaked. RFC 7009 /revoke always returns 200 OK (even for unknown tokens) and sets active=False so RFC 7662 /introspect immediately reports {"active": false}—giving instant revocation at the cost of a server lookup.`,
 run:{cmd:`$ python3 opaque_introspect.py
Opaque token sample (no claims inside): op_4jK9xL2mPqR7vW1...
Before revoke -> /introspect: {'active': True, 'sub': 'usr_42', 'aud': 'https://billing.api', 'scope': 'invoices:read', 'exp': 1798000900}
POST /revoke status: 200
After revoke  -> /introspect: {'active': False}`}},

{title:`Shield a browser SPA with a Backend-for-Frontend (BFF) cookie gateway`,
 what:`Build a minimal BFF session layer that completes the OIDC callback server-side, stores access and refresh tokens in server-side session storage, sets an HttpOnly; Secure; SameSite=Lax cookie for the browser, and attaches Authorization: Bearer only on the server-to-API hop.`,
 files:[{name:`bff_gateway.py`,lang:`py`,code:`import secrets

SESSIONS = {}

def complete_callback(tokens: dict) -> dict:
    sid = "sess_" + secrets.token_urlsafe(24)
    SESSIONS[sid] = {
        "access_token": tokens["access_token"],
        "refresh_token": tokens["refresh_token"],
    }
    cookie = "sid=%s; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600" % sid
    return {"status": 302, "Location": "/dashboard", "Set-Cookie": cookie, "sid": sid}

def proxy_api_call(cookie_sid: str, path: str) -> dict:
    sess = SESSIONS.get(cookie_sid)
    if not sess:
        return {"status": 401, "error": "not_authenticated"}
    upstream_headers = {"Authorization": "Bearer " + sess["access_token"]}
    return {"status": 200, "proxied_to": "https://billing.internal" + path, "auth_sent": upstream_headers["Authorization"][:22] + "..."}

cb = complete_callback({"access_token": "eyJ.at_secret.sig", "refresh_token": "rt_01"})
print("Browser receives cookie:", cb["Set-Cookie"])
print("JS document.cookie sees: '' (HttpOnly blocks script reads)")
print("BFF proxy to API:      ", proxy_api_call(cb["sid"], "/v1/invoices"))`}],
 hood:`The browser never holds an access token, refresh token, or client secret. Even if an XSS script runs inside the React bundle, document.cookie and localStorage expose zero OAuth tokens; the BFF translates the HttpOnly session cookie into an Authorization: Bearer header only on the private backend hop.`,
 run:{cmd:`$ python3 bff_gateway.py
Browser receives cookie: sid=sess_9nP2xL8qR4vT7yW1zA3bC5dE; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600
JS document.cookie sees: '' (HttpOnly blocks script reads)
BFF proxy to API:       {'status': 200, 'proxied_to': 'https://billing.internal/v1/invoices', 'auth_sent': 'Bearer eyJ.at_secret.s...'}`}},

{title:`Write security regression tests for open redirects, alg confusion, and token mix-ups`,
 what:`Verify three critical defenses in an automated test harness: exact redirect_uri equality (rejecting prefix and path-traversal bypasses), pinned asymmetric algorithm verification (rejecting HS256 tokens signed with a public key string), and strict aud/typ separation (rejecting an ID token sent to an API).`,
 files:[{name:`security_guards.py`,lang:`py`,code:`import jwt

REGISTERED = {"https://app.example.com/auth/callback"}

def check_redirect_uri(uri: str) -> bool:
    return uri in REGISTERED

def verify_pinned(token: str, key, expected_aud: str) -> str:
    hdr = jwt.get_unverified_header(token)
    if hdr.get("alg") != "ES256":
        return "REJECT: disallowed alg=" + str(hdr.get("alg"))
    if hdr.get("typ") != "at+jwt":
        return "REJECT: disallowed typ=" + str(hdr.get("typ"))
    jwt.decode(token, key, algorithms=["ES256"], audience=expected_aud)
    return "ACCEPT"

for uri in [
    "https://app.example.com/auth/callback",
    "https://app.example.com/auth/callback.evil.com",
    "https://app.example.com/auth/callback/../open?next=evil.com",
]:
    print("redirect_uri %-58s -> %s" % (uri, "OK" if check_redirect_uri(uri) else "BLOCKED"))

hs256_confused = jwt.encode({"sub": "admin", "aud": "billing-api"}, "public-key-pem-bytes", algorithm="HS256", headers={"typ": "at+jwt"})
print("HS256 confusion attempt ->", verify_pinned(hs256_confused, "public-key-pem-bytes", "billing-api"))`}],
 hood:`Exact set membership eliminates open-redirect bypasses like suffix domains or dot-segment traversal without fragile regexes. Pinning algorithms=["ES256"] and checking typ=="at+jwt" guarantees an attacker cannot coerce an asymmetric verifier into accepting an HS256 MAC or an OIDC ID token.`,
 run:{cmd:`$ python3 security_guards.py
redirect_uri https://app.example.com/auth/callback                      -> OK
redirect_uri https://app.example.com/auth/callback.evil.com             -> BLOCKED
redirect_uri https://app.example.com/auth/callback/../open?next=evil.com -> BLOCKED
HS256 confusion attempt -> REJECT: disallowed alg=HS256`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'oauth-q-01',short:`OIDC vs OAuth`,q:`What does adding the openid scope to an OAuth 2.0 Authorization Code request enable?`,
 opts:[
  "It asks the server to return a signed OIDC ID token authenticating the user",
  "It encrypts every access token with the client's public key automatically on transit",
  "It removes the requirement to validate redirect_uri and state during the login callback",
  "It grants the client permanent administrative scopes across every registered resource server"
 ],ans:0,
 exp:`OAuth 2.0 handles delegated authorization via access tokens; adding the openid scope activates OpenID Connect so the Authorization Server returns a signed ID token proving who authenticated.`},

{id:'oauth-q-02',short:`Four roles`,q:`In OAuth 2.0 terminology, which role validates the Bearer access token and serves protected business data?`,
 opts:[
  "The Resource Owner, who runs the protected database and signs every incoming request",
  "The Authorization Server, which hosts every microservice database and business endpoint",
  "The Resource Server, which verifies the token and enforces scopes on API endpoints",
  "The Confidential Client, which mints its own access tokens whenever a user signs in"
 ],ans:2,
 exp:`The Authorization Server mints tokens; the Client presents them; the Resource Server (your API) validates the access token and enforces scopes and object-level authorization.`},

{id:'oauth-q-03',short:`PKCE purpose`,q:`Why does Authorization Code with PKCE send code_challenge (S256) on the redirect and code_verifier at POST /token?`,
 opts:[
  "To encrypt the user's password inside the URL query string before reaching the identity provider",
  "To bind the authorization code to the client that started the flow so stolen codes fail",
  "To let public single-page apps skip TLS encryption when calling the back-channel token endpoint",
  "To replace the access token's cryptographic signature so resource servers never fetch JWKS keys"
 ],ans:1,
 exp:`PKCE proves that the party redeeming the authorization code at POST /token holds the original secret code_verifier whose SHA-256 digest was sent in /authorize, neutralizing code interception.`},

{id:'oauth-q-04',short:`Deprecated grants`,q:`Why are the OAuth 2.0 Implicit grant and Resource Owner Password Credentials (ROPC) deprecated in OAuth 2.1?`,
 opts:[
  "Because neither grant supports JSON payloads or HTTPS connections on modern web browsers",
  "Because both grants require hardware security keys that mobile phones cannot support reliably",
  "Because both grants issue opaque tokens that cannot be parsed by JavaScript single-page applications",
  "Because Implicit exposes tokens in URLs and ROPC exposes user passwords to client applications"
 ],ans:3,
 exp:`Implicit puts access tokens in browser URLs and history without back-channel proof, while ROPC forces clients to handle raw passwords and breaks MFA/SSO. Authorization Code + PKCE replaces both.`},

{id:'oauth-q-05',short:`M2M grant`,q:`A nightly Python job syncs invoices between two backend services with no human user present. Which OAuth 2.0 grant fits best?`,
 opts:[
  "Authorization Code with PKCE driven by a headless browser submitting an admin user's password",
  "Implicit grant with response_type=token so the worker receives a token in a single redirect",
  "Client Credentials grant with narrow scopes and in-memory caching of short-lived tokens",
  "OpenID Connect Hybrid flow returning an ID token so the API knows which employee deployed it"
 ],ans:2,
 exp:`Client Credentials is designed specifically for machine-to-machine workloads: the service authenticates itself, requests minimal scopes, and caches the short-lived access token until near expiry.`},

{id:'oauth-q-06',short:`ID vs Access`,q:`A mobile app sends its OIDC id_token in the Authorization: Bearer header when calling GET /v1/invoices. What should the Billing API do?`,
 opts:[
  "Reject it with 401 because aud is the client app and typ is not an access token",
  "Accept it whenever the IdP signature is valid because it already identifies the logged-in user",
  "Forward it to the Authorization Server /userinfo endpoint to exchange it for write permissions",
  "Accept it for read-only GET endpoints and only require an access token on POST or DELETE calls"
 ],ans:0,
 exp:`ID tokens are issued for the client (aud = client_id) to prove login, not for resource APIs. Resource servers must require access tokens minted for their own audience (and typ=at+jwt where supported).`},

{id:'oauth-q-07',short:`Signed not secret`,q:`An ES256-signed JWT access token is logged accidentally by a proxy. What can someone who reads that log line do without the private key?`,
 opts:[
  "Change the scope claim to admin:all and keep the original ECDSA signature valid everywhere",
  "Derive the Authorization Server's private ECDSA key directly from the Base64URL header fields",
  "Neither read the claims nor tamper with them because JWS tokens are always encrypted with AES",
  "Decode and read the header and payload claims, though any edits will break signature checks"
 ],ans:3,
 exp:`A JWS (header.payload.signature) is Base64URL-encoded and cryptographically signed, not encrypted. Anyone with the token can read its claims, so never store secrets or sensitive PII inside a JWS.`},

{id:'oauth-q-08',short:`JWKS rotation`,q:`What is the safe order of steps for rotating an Authorization Server's asymmetric signing key with zero downtime?`,
 opts:[
  "Remove the old key from JWKS first, switch signing immediately, then tell every API to restart",
  "Publish the new public key in JWKS, switch signing to it, then retire the old key after max TTL",
  "Reuse the same kid string for the new key pair so cached verifiers overwrite the old key at once",
  "Switch every Resource Server to HS256 during the rotation window and switch back after ten minutes"
 ],ans:1,
 exp:`Dual-publishing the new kid before switching the signer—and keeping the old kid published until all previously issued tokens expire—ensures both old and new tokens verify cleanly with zero 401 spikes.`},

{id:'oauth-q-09',short:`Unknown kid`,q:`A Resource Server receives a JWT whose header kid is not in its cached JWKS. How should it respond?`,
 opts:[
  "Fall back to skipping signature verification until the hourly scheduled JWKS refresh finishes",
  "Do a rate-limited JWKS refresh, look up the kid again, and reject with 401 if missing",
  "Trigger an unbounded synchronous JWKS fetch on every single request carrying an unknown kid",
  "Try verifying the token against every key ever cached since startup, ignoring the kid header"
 ],ans:1,
 exp:`A rate-limited refresh (for example, at most once every 30 seconds) picks up newly rotated keys immediately while preventing attackers from DoSing the IdP with bogus kid headers.`},

{id:'oauth-q-10',short:`state vs nonce`,q:`In an OIDC Authorization Code flow, what distinct attacks do state and nonce prevent?`,
 opts:[
  "state encrypts the authorization code in transit while nonce replaces the PKCE code_verifier check",
  "state prevents expired access tokens while nonce enforces scope checks inside resource servers",
  "state pins the JWT signing algorithm while nonce forces exact redirect_uri matching on the server",
  "state blocks login CSRF at the callback while nonce binds the signed ID token against replay"
 ],ans:3,
 exp:`state binds the browser's callback request to the session that started the flow (preventing login CSRF), while nonce is echoed inside the signed ID token to bind that token to the current authentication request.`},

{id:'oauth-q-11',short:`alg pinning`,q:`Why must a JWT verifier pin allowed algorithms in server code instead of passing the token's own header alg into the verify call?`,
 opts:[
  "To block alg=none unsigned tokens and asymmetric-to-HMAC key confusion attacks",
  "Because the JWT specification forbids including an alg field in the JSON header",
  "Because Python and Java JWT libraries cannot parse Base64URL headers before decoding",
  "To allow resource servers to verify both RS256 and HS256 tokens using the same public PEM"
 ],ans:0,
 exp:`Trusting an untrusted token's alg header lets an attacker send alg=none or sign a forged HS256 token using the server's public key bytes as an HMAC secret. Always pin allowed algorithms server-side.`},

{id:'oauth-q-12',short:`Clock skew`,q:`A valid JWT fails intermittently on one API node with "token not yet valid" right after login. Which claim and configuration most likely explain it?`,
 opts:[
  "The jti claim is duplicated across nodes so the JWT library rejects tokens for sixty seconds",
  "The kid claim changed mid-second so the verifier refused to check the token's exp timestamp",
  "The nbf (or iat) claim is slightly ahead due to clock drift and leeway is set to zero",
  "The iss claim uses HTTPS while the local node clock is configured in a different time zone"
 ],ans:2,
 exp:`Small NTP clock skew between the IdP and a Resource Server makes nbf look slightly in the future. Allowing a tight leeway (e.g., 30 seconds) on exp and nbf prevents false rejections without weakening expiry.`},

{id:'oauth-q-13',short:`Refresh reuse`,q:`Under refresh token rotation with reuse detection, what happens if an already-used refresh token is presented again at POST /token?`,
 opts:[
  "The server replays the previous access token idempotently so flaky networks never drop sessions",
  "The server issues a fresh refresh token and sends a warning header without revoking earlier tokens",
  "The server accepts the token once more after verifying the user's browser User-Agent matches",
  "The server rejects the call with invalid_grant and revokes the entire refresh token family"
 ],ans:3,
 exp:`Reusing a spent refresh token indicates either the attacker or the legitimate client is behind a stolen rotation; revoking the entire token family immediately kicks out the attacker and forces clean re-authentication.`},

{id:'oauth-q-14',short:`Opaque tokens`,q:`When is an opaque reference token with RFC 7662 introspection preferable to a purely stateless JWT?`,
 opts:[
  "When the frontend JavaScript needs to decode user profile claims directly from the access token",
  "When instant revocation and hiding internal claims from clients are top priorities",
  "When you want every microservice to verify tokens offline with zero network calls to the IdP",
  "When the Authorization Server has no database and cannot track active sessions or revocations"
 ],ans:1,
 exp:`Opaque tokens leak zero claims to clients and become invalid the millisecond POST /revoke runs, because Resource Servers check active status via RFC 7662 introspection (or a gateway phantom-token exchange).`},

{id:'oauth-q-15',short:`BFF pattern`,q:`How does the Backend-for-Frontend (BFF) pattern reduce the blast radius of XSS in a browser SPA?`,
 opts:[
  "It sanitizes all React components automatically so XSS vulnerabilities can never execute in the DOM",
  "It encrypts access tokens inside localStorage using a key fetched from a public configuration file",
  "It stores tokens server-side and gives the browser only an HttpOnly, Secure, SameSite cookie",
  "It switches the SPA from Authorization Code + PKCE back to the Implicit grant without cookies"
 ],ans:2,
 exp:`Because HttpOnly cookies cannot be read by JavaScript and raw tokens stay on the BFF server, an XSS payload cannot exfiltrate access or refresh tokens to replay from another machine.`},

{id:'oauth-q-16',short:`Open redirect`,q:`An Authorization Server registers https://app.example.com/callback and validates redirect_uri with startswith(). Why is this risky?`,
 opts:[
  "An attacker can craft callback.evil.com or a path traversal URL to steal authorization codes",
  "Browser history refuses to store URLs longer than fifty characters unless wildcards are used",
  "PKCE S256 challenges fail to hash correctly whenever startswith() is used on HTTPS origins",
  "OAuth 2.0 requires regex matching on every query parameter instead of matching the path prefix"
 ],ans:0,
 exp:`Prefix matching lets attackers bypass the origin (callback.evil.com) or bounce codes through an open redirect on the same host (/callback/../redirect). RFC 9700 requires exact string equality.`},

{id:'oauth-q-17',short:`401 vs 403`,q:`A request arrives at POST /v1/invoices with a valid, unexpired ES256 access token for billing-api, but its scope is only invoices:read. What status should the API return?`,
 opts:[
  "403 Forbidden (insufficient_scope), because the token is valid but lacks write permission",
  "401 Unauthorized, because any missing OAuth scope means the JWT signature could not be trusted",
  "404 Not Found, because OAuth 2.0 forbids returning 403 when a valid Bearer token is present",
  "400 Bad Request, because the client should have requested an ID token instead of an access token"
 ],ans:0,
 exp:`401 Unauthorized is for missing, expired, or invalid tokens; 403 Forbidden (optionally with WWW-Authenticate: Bearer error="insufficient_scope") is for a valid token that lacks the required permission.`},

{id:'oauth-q-18',short:`Asymmetric vs HS256`,q:`Why is ES256 or RS256 strongly preferred over a shared HS256 secret when ten independent microservices verify tokens from one IdP?`,
 opts:[
  "Because HS256 signatures cannot cover the exp or aud claims inside a standard RFC 7519 payload",
  "Because browsers reject any HTTP Authorization header containing an HMAC-signed JWT token",
  "Because HS256 tokens are encrypted by default and cannot be inspected during API troubleshooting",
  "Because any microservice with the shared HS256 secret can forge tokens for other APIs"
 ],ans:3,
 exp:`Symmetric HS256 uses the exact same secret to sign and verify, turning every verifier into a potential token issuer. Asymmetric signing confines the private key strictly to the Authorization Server.`},

{id:'oauth-q-19',short:`Token audience`,q:`You have two APIs—Orders API and Billing API—served by the same IdP. What happens if Billing API validates iss and exp but skips checking aud?`,
 opts:[
  "Billing API will reject every valid billing token because aud is mandatory for ECDSA math",
  "A token minted for Orders API can be replayed against Billing API if scopes overlap or collide",
  "The IdP will automatically rotate its JWKS signing keys on every request to compensate for it",
  "Clients will be unable to refresh their tokens because refresh tokens require Billing API's aud"
 ],ans:1,
 exp:`Without aud validation, an access token issued for one resource server (or even a compromised lower-privilege service) can be replayed against another API trusting the same IdP—classic token confusion.`},

{id:'oauth-q-20',short:`Revocation endpoint`,q:`When a client sends a refresh token to an RFC 7009 POST /revoke endpoint, what behavior should it expect?`,
 opts:[
  "The endpoint returns 404 Not Found whenever the token was already expired or previously revoked",
  "The endpoint returns a replacement refresh token in the response body so the user stays logged in",
  "The endpoint returns 200 OK even for already-invalid tokens and invalidates the token server-side",
  "The endpoint pushes a synchronous webhook to every browser tab to wipe localStorage immediately"
 ],ans:2,
 exp:`RFC 7009 specifies that POST /revoke responds with 200 OK whether the token was active, already revoked, or unknown (to avoid leaking token validity) while invalidating the token and optionally its linked grant.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'oauth-d-01',title:`An unsigned token granted admin access to the Billing API`,
 symptom:`Security audit log:
GET /v1/admin/refunds -> 200 OK
Decoded JWT header: {"alg": "none", "typ": "at+jwt"}
Decoded JWT payload: {"sub": "attacker", "aud": "billing-api", "scope": "admin:refunds"}
Signature segment: "" (empty)`,
 file:`auth_middleware.py`,lang:`py`,code:`def verify_token(tok: str, pub_key: str) -> dict:
    # look here: verification options disable signature enforcement
    return jwt.decode(tok, pub_key, options={"verify_signature": False})`,
 opts:[
  "Signature verification is disabled and allowed algorithms are not pinned",
  "The Authorization Server forgot to include a kid field inside the JWT header",
  "The Resource Server failed to encrypt the JWT payload with AES before decoding it",
  "The client used Authorization Code + PKCE instead of the legacy Implicit grant flow"
 ],ans:0,
 exp:`Disabling signature verification (or allowing alg=none) lets anyone forge arbitrary claims with an empty signature. Always require signature verification and pin allowed algorithms such as algorithms=["ES256"].`},

{id:'oauth-d-02',title:`A frontend ID token unlocked endpoints on the Billing API`,
 symptom:`Audit finding:
Client sent OIDC id_token (aud="web-bff", typ="JWT", no scope) to GET /v1/invoices
Billing API responded: 200 OK (returned 42 invoices)
Expected: 401 Unauthorized`,
 file:`billing_auth.py`,lang:`py`,code:`def authenticate(tok: str, jwks_key) -> dict:
    # look here: issuer is checked, but target audience and token type are skipped
    return jwt.decode(tok, jwks_key, algorithms=["ES256"],
                      issuer="https://idp.example.com", options={"verify_aud": False})`,
 opts:[
  "The IdP signed the ID token with ES256 instead of using a symmetric HS256 secret",
  "The Billing API failed to fetch a fresh JWKS document from /.well-known/jwks.json",
  "Audience and token-type checks are bypassed, allowing ID token substitution",
  "The browser stored the ID token in an HttpOnly cookie instead of localStorage"
 ],ans:2,
 exp:`Turning off verify_aud (and ignoring typ=at+jwt plus required scopes) lets any token signed by the same IdP—including an OIDC ID token meant only for web-bff—authenticate API calls.`},

{id:'oauth-d-03',title:`Every logged-in user hit 401 spikes right after key rotation`,
 symptom:`14:00:00Z IdP rotated signing key from key-2026-01 to key-2026-02
14:00:02Z Orders API error rate jumped from 0.01% to 100% (401 InvalidSignatureError)
14:15:00Z Error rate stayed 100% until Orders API pods were manually restarted`,
 file:`jwks_loader.py`,lang:`py`,code:`JWKS = requests.get("https://idp.example.com/.well-known/jwks.json").json()

def get_key(kid: str):
    # look here: loaded once at boot and never refreshed on an unknown kid
    return next(k for k in JWKS["keys"] if k["kid"] == kid)`,
 opts:[
  "The IdP kept key-2026-01 published for too long after switching to key-2026-02",
  "JWKS keys are fetched only at startup with no refresh on unknown kid",
  "ES256 keys cannot be rotated without changing the Authorization Server issuer URL",
  "The Orders API validated nbf with a 30-second leeway instead of zero clock skew"
 ],ans:1,
 exp:`Loading JWKS once at process boot means newly rotated kid values are never discovered until a restart. Cache JWKS with a TTL and trigger a rate-limited refresh whenever an unknown kid arrives.`},

{id:'oauth-d-04',title:`A single XSS bug exfiltrated long-lived sessions across the SPA`,
 symptom:`Incident report:
A compromised third-party widget injected 12 lines of JavaScript on app.example.com.
Within 60 seconds, attackers called api.example.com from external IPs using stolen
access_token and refresh_token values belonging to 180 active users.`,
 file:`auth_store.js`,lang:`java`,code:`export function saveSession(tokenResponse) {
  // look here: raw bearer and refresh tokens persisted in script-readable storage
  localStorage.setItem("access_token", tokenResponse.access_token);
  localStorage.setItem("refresh_token", tokenResponse.refresh_token);
}`,
 opts:[
  "The SPA used Authorization Code + PKCE instead of posting passwords with ROPC",
  "The API validated ES256 tokens locally instead of calling RFC 7662 /introspect",
  "The Authorization Server issued short-lived 15-minute access tokens to the SPA",
  "Raw tokens were stored in XSS-readable localStorage instead of behind a BFF"
 ],ans:3,
 exp:`Any JavaScript running on the origin can read localStorage and ship tokens off-box. Moving token handling to a Backend-for-Frontend with HttpOnly, Secure, SameSite cookies keeps raw tokens unreachable from scripts.`},

{id:'oauth-d-05',title:`Authorization codes leaked to an attacker domain via a crafted link`,
 symptom:`Phishing URL reported by a customer:
https://idp.example.com/authorize?response_type=code&client_id=web-bff
  &redirect_uri=https://app.example.com/callback.evil.com&scope=openid
IdP redirected the user's browser to https://app.example.com/callback.evil.com?code=ac_91f2`,
 file:`authorize_view.py`,lang:`py`,code:`def is_allowed_redirect(client, candidate_uri: str) -> bool:
    # look here: prefix match accepts attacker hostnames sharing the registered prefix
    return any(candidate_uri.startswith(u) for u in client.redirect_uris)`,
 opts:[
  "The client omitted the openid scope, causing the IdP to disable HTTPS enforcement",
  "Prefix matching on redirect_uri allowed an open redirect to a crafted domain",
  "The authorization code was shorter than 43 characters, breaking Base64URL encoding",
  "The BFF failed to send its client_secret on the front-channel /authorize redirect"
 ],ans:1,
 exp:`startswith("https://app.example.com/callback") matches https://app.example.com/callback.evil.com and path traversal tricks. Validate redirect_uri with exact string equality against pre-registered URIs.`},

{id:'oauth-d-06',title:`A forged HS256 token bypassed an RS256 API verifier`,
 symptom:`Pen-test finding on Exports API:
Attacker fetched the IdP's public RSA PEM from /.well-known/jwks.json,
signed a crafted payload using HMAC-SHA256 with that public PEM as the secret,
and Exports API returned 200 OK with admin export data.`,
 file:`exports_verify.py`,lang:`py`,code:`def decode_bearer(tok: str, rsa_pub_pem: bytes) -> dict:
    hdr = jwt.get_unverified_header(tok)
    # look here: the untrusted token header selects the verification algorithm
    return jwt.decode(tok, rsa_pub_pem, algorithms=[hdr["alg"]], audience="exports-api")`,
 opts:[
  "Trusting the header alg enabled RS256-to-HS256 algorithm confusion",
  "Publishing the RSA public key in /.well-known/jwks.json exposed the private key",
  "The verifier checked audience=exports-api instead of skipping audience validation",
  "Using RSA 2048-bit keys allows anyone to factor the modulus during an HTTP request"
 ],ans:0,
 exp:`Passing algorithms=[hdr["alg"]] lets an attacker switch alg to HS256 so the library treats the known public PEM bytes as a symmetric HMAC secret. Always pin allowed asymmetric algorithms in code.`},

{id:'oauth-d-07',title:`A suspended employee kept downloading invoices for 19 more hours`,
 symptom:`09:00Z HR disabled user usr_42 in the Identity Provider and called POST /revoke.
09:15Z .. 23:45Z usr_42's laptop continued calling GET /v1/invoices -> 200 OK.
Access finally stopped the next morning when exp was reached.`,
 file:`idp_config.yaml`,lang:`yaml`,code:`token_policy:
  access_token_format: jwt
  # look here: stateless 24-hour TTL with no introspection or revocation check
  access_token_ttl_seconds: 86400
  refresh_token_rotation: false`,
 opts:[
  "POST /revoke returned 200 OK instead of 204 No Content, so the client ignored it",
  "The employee's browser cached the 200 OK HTTP response headers for a full day",
  "The IdP rotated its JWKS key after 09:00Z, keeping the old token alive longer",
  "Stateless 24-hour JWTs remained valid locally until expiry despite revocation"
 ],ans:3,
 exp:`Purely stateless JWTs are verified offline until exp. Keep access JWTs short-lived (5 to 15 minutes) with rotated refresh tokens—and use opaque tokens with RFC 7662 introspection (or a fast deny-list) where instant revocation is required.`},

{id:'oauth-d-08',title:`Stolen refresh token stayed active for weeks without triggering an alert`,
 symptom:`Forensics timeline:
Day 1: Attacker copied refresh_token rt_77a1 from a compromised laptop.
Days 1-14: Both the victim and the attacker refreshed access tokens 40+ times using rt_77a1.
Zero errors or forced logouts occurred on either device.`,
 file:`token_service.py`,lang:`py`,code:`def handle_refresh(rt_id: str) -> dict:
    rec = REFRESH_DB.get(rt_id)
    if not rec or rec["revoked"]:
        raise OAuthError("invalid_grant")
    # look here: the same refresh token stays reusable indefinitely without rotation
    return {"access_token": mint_access(rec["sub"]), "refresh_token": rt_id}`,
 opts:[
  "The access token TTL was too short, forcing both clients to refresh too often",
  "The refresh endpoint used HTTPS back-channel TLS instead of URL fragment delivery",
  "Refresh tokens were never rotated, so replay and theft went completely undetected",
  "The IdP omitted the nonce claim from the refresh response, breaking replay checks"
 ],ans:2,
 exp:`Returning the same reusable refresh token lets an attacker silently share the session indefinitely. Rotate refresh tokens on every use, track them by family_id, and revoke the whole family on reuse.`},

{id:'oauth-d-09',title:`An attacker forced a victim's browser into the attacker's own account`,
 symptom:`Bug bounty report (Login CSRF):
Attacker started OIDC login, paused at /auth/callback?code=ac_evil,
and tricked the victim's browser into loading that callback URL.
The victim's browser was silently signed into the attacker's account so saved payment methods were captured.`,
 file:`bff_callback.py`,lang:`py`,code:`@app.get("/auth/callback")
def callback(code: str, state: str | None = None, req: Request = None):
    # look here: callback exchanges the code without binding state to the browser session
    tokens = exchange_code_with_idp(code)
    return set_session_cookie(tokens)`,
 opts:[
  "Missing state validation let an attacker inject their own authorization code",
  "The IdP returned an authorization code instead of returning tokens in a URL fragment",
  "The BFF marked its session cookie HttpOnly, which prevented React from checking login",
  "The Resource Server skipped checking nbf when the victim later loaded the dashboard"
 ],ans:0,
 exp:`Without generating a per-session state token before /authorize and verifying it on /callback (alongside PKCE bound to the session), an attacker can force a victim to redeem the attacker's authorization code.`},

{id:'oauth-d-10',title:`Nightly billing sync broke when a former engineer's account was disabled`,
 symptom:`02:00Z CronJob invoice-sync exited with 401 invalid_grant: "user account disabled"
PagerDuty alert: 14,000 invoices failed to export to the data warehouse.
Vault secret showed username="alex.chen@ledgerflow.io" and a stored password.`,
 file:`sync_job.py`,lang:`py`,code:`def fetch_token() -> str:
    # look here: M2M daemon authenticates with a human user's password via ROPC
    r = requests.post(TOKEN_URL, data={
        "grant_type": "password", "username": ENV["SYNC_USER"], "password": ENV["SYNC_PASS"],
    })
    return r.json()["access_token"]`,
 opts:[
  "The daemon failed to include an OIDC nonce parameter in its token request body",
  "The worker relied on a human user's ROPC credentials instead of Client Credentials",
  "The Billing API refused to accept short-lived access tokens during overnight hours",
  "The cron job cached its access token in memory for 10 minutes instead of 24 hours"
 ],ans:1,
 exp:`Machine-to-machine workloads should never borrow human accounts or use deprecated ROPC. Give the daemon its own OAuth client identity using grant_type=client_credentials scoped strictly to invoices:export.`}
];
