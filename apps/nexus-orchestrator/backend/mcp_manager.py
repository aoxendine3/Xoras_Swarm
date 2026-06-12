import asyncio
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

class MCPManager:
    """
    Manages connections to standard MCP (Model Context Protocol) servers.
    Provides Universal Tool Access to the LangGraph Swarm.
    """
    def __init__(self, command: str, args: list[str]):
        self.server_params = StdioServerParameters(
            command=command,
            args=args,
            env=None
        )
        self.session = None
        self._client_ctx = None
        self._session_ctx = None

    async def initialize(self):
        self._client_ctx = stdio_client(self.server_params)
        read, write = await self._client_ctx.__aenter__()
        self._session_ctx = ClientSession(read, write)
        self.session = await self._session_ctx.__aenter__()
        await self.session.initialize()

    async def get_available_tools(self):
        if not self.session:
            await self.initialize()
        response = await self.session.list_tools()
        return response.tools

    async def execute_tool(self, tool_name: str, args: dict):
        if not self.session:
            await self.initialize()
        return await self.session.call_tool(tool_name, arguments=args)

    async def close(self):
        if self._session_ctx:
            await self._session_ctx.__aexit__(None, None, None)
        if self._client_ctx:
            await self._client_ctx.__aexit__(None, None, None)

# Default FileSystem Server
filesystem_mcp = MCPManager(
    command="npx",
    args=["-y", "@modelcontextprotocol/server-filesystem", "/Users/ajoxendine68"]
)
