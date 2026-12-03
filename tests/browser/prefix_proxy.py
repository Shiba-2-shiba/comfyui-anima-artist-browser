"""Loopback-only test reverse proxy; reject frontend requests outside the prefix."""
import argparse
import asyncio

from aiohttp import ClientSession, WSMsgType, web

parser = argparse.ArgumentParser()
parser.add_argument("--upstream", default="http://127.0.0.1:18766")
parser.add_argument("--port", type=int, default=18767)
opts = parser.parse_args()
prefix = "/proxy/8188"
hop_headers = {
    "connection", "content-length", "content-encoding", "transfer-encoding",
    "upgrade", "keep-alive", "te", "trailer",
}


async def relay(source, target):
    async for msg in source:
        if msg.type == WSMsgType.TEXT:
            await target.send_str(msg.data)
        elif msg.type == WSMsgType.BINARY:
            await target.send_bytes(msg.data)


async def forward(request):
    path = request.raw_path
    if not path.startswith(prefix + "/"):
        raise web.HTTPNotFound()
    url = opts.upstream + path[len(prefix):]
    headers = {k: v for k, v in request.headers.items() if k.lower() not in hop_headers}
    session = request.app["session"]
    if request.headers.get("Upgrade", "").lower() == "websocket":
        async with session.ws_connect(url) as upstream:
            ws = web.WebSocketResponse()
            await ws.prepare(request)
            tasks = [asyncio.create_task(relay(ws, upstream)), asyncio.create_task(relay(upstream, ws))]
            _, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in pending:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            return ws
    async with session.request(request.method, url, headers=headers, data=await request.read()) as response:
        return web.Response(status=response.status, body=await response.read(), headers={
            k: v for k, v in response.headers.items() if k.lower() not in hop_headers
        })


async def client(app):
    async with ClientSession() as session:
        app["session"] = session
        yield


app = web.Application()
app.cleanup_ctx.append(client)
app.router.add_route("*", "/{path:.*}", forward)
web.run_app(app, host="127.0.0.1", port=opts.port)
