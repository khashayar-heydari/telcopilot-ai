from mcp.server.fastmcp import FastMCP
from .guide import lookup

server = FastMCP("TelcoPilot")


@server.tool()
def search_terms(question: str) -> str:
    """Look up public terms for the fictional Norwegian carrier."""
    return lookup(question) or "Ingen treff"


if __name__ == "__main__":
    server.run(transport="stdio")
