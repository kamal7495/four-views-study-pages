import asyncio
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main() -> None:
    params = StdioServerParameters(command=sys.executable, args=["mcp_server.py"])
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = await session.list_tools()
            print("tools:", [t.name for t in tools.tools])
            r = await session.call_tool("triage_incident", {"service": "checkout", "thread_id": "INC-4025"})
            print("call 1:", r.structured_content or r.content[0].text)
            r = await session.call_tool("decide", {"thread_id": "INC-4025", "approved": True})
            print("call 2:", r.structured_content or r.content[0].text)


asyncio.run(main())
