"""A stand-in authorization server and a resource-server token verifier for the lab (HS256 JWTs, one shared secret).
A real deployment uses an OAuth 2.1 authorization server that signs with an asymmetric key and publishes its JWKS."""
import time
import jwt
from mcp.server.auth.provider import AccessToken

ISSUER = "http://127.0.0.1:9000"                    # the lab's "authorization server"
RESOURCE = "http://127.0.0.1:8781/mcp"              # canonical URI of THIS MCP server (RFC 8707)
SECRET = "lab-only-shared-secret-not-for-production-0123456789"


def mint(sub: str, scope: str, aud: str = RESOURCE, ttl: int = 300, iss: str = ISSUER) -> str:
    now = int(time.time())
    return jwt.encode({"iss": iss, "sub": sub, "aud": aud, "scope": scope, "iat": now, "exp": now + ttl}, SECRET, algorithm="HS256")


class JwtVerifier:
    """Validates signature, expiry, issuer and AUDIENCE: a token minted for another resource is refused."""
    async def verify_token(self, token: str) -> AccessToken | None:
        try:
            c = jwt.decode(token, SECRET, algorithms=["HS256"], audience=RESOURCE, issuer=ISSUER)
        except jwt.PyJWTError:
            return None
        return AccessToken(token=token, client_id=c["sub"], subject=c["sub"], scopes=c["scope"].split(), expires_at=c["exp"], resource=c["aud"], claims={"iss": c["iss"]})
