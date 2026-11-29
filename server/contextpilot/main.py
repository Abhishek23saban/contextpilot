from contextlib import asynccontextmanager
from pathlib import Path
import secrets

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import auth, conversations
from .config import Settings
from .database import build_database
from .models import Base
from .provider import ChatProvider
from .security import RateLimiter, check_write_request, password_hasher


class SecurityHeadersMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        # Reject oversized JSON before framework parsing; buffering is bounded to 64 KB.
        if scope.get('path', '').startswith('/api') and scope['method'] in {'POST', 'PATCH', 'PUT'}:
            parts = []
            total = 0
            while True:
                message = await receive()
                if message['type'] == 'http.disconnect':
                    return
                total += len(message.get('body', b''))
                if total > 65536:
                    response = JSONResponse({'detail': 'Request body is too large.'}, status_code=413)
                    return await response(scope, receive, send)
                parts.append(message.get('body', b''))
                if not message.get('more_body', False):
                    break
            replayed = False

            async def buffered_receive():
                nonlocal replayed
                if not replayed:
                    replayed = True
                    return {'type': 'http.request', 'body': b''.join(parts), 'more_body': False}
                return await receive()
            app_receive = buffered_receive
        else:
            app_receive = receive

        async def secure_send(message):
            if message['type'] == 'http.response.start':
                headers = list(message.get('headers', []))
                headers.extend([
                    (b'x-content-type-options', b'nosniff'),
                    (b'x-frame-options', b'DENY'),
                    (b'referrer-policy', b'no-referrer'),
                    (b'permissions-policy', b'camera=(), microphone=(), geolocation=()'),
                ])
                if scope.get('path', '').startswith('/api'):
                    headers.append((b'cache-control', b'no-store'))
                message['headers'] = headers
            await send(message)
        await self.app(scope, app_receive, secure_send)


def create_app(settings: Settings | None = None, provider=None) -> FastAPI:
    settings = settings or Settings()
    engine, factory = build_database(settings.database_url)

    @asynccontextmanager
    async def lifespan(app):
        # Local convenience only. Production schema changes are managed by Alembic.
        if settings.app_env != 'production':
            Base.metadata.create_all(engine)
        yield
        engine.dispose()

    app = FastAPI(title='ContextPilot API', version='1.0.0', lifespan=lifespan,
                  docs_url='/api/docs' if settings.app_env != 'production' else None,
                  redoc_url=None, openapi_url='/api/openapi.json' if settings.app_env != 'production' else None)
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = factory
    app.state.provider = provider or ChatProvider(settings)
    app.state.limiter = RateLimiter()
    app.state.dummy_password_hash = password_hasher.hash(secrets.token_urlsafe(24))
    app.add_middleware(SecurityHeadersMiddleware)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, exc: RequestValidationError):
        # Pydantic includes rejected input by default; never echo passwords or prompts.
        errors = [{'loc': list(error['loc']), 'msg': error['msg'], 'type': error['type']} for error in exc.errors()]
        return JSONResponse({'detail': errors}, status_code=422)

    api = APIRouter(prefix='/api', dependencies=[Depends(check_write_request)])

    @api.get('/health')
    def health():
        return {'status': 'ok', 'llm_configured': settings.llm_configured, 'model': settings.llm_model}

    api.include_router(auth.router)
    api.include_router(conversations.router)
    app.include_router(api)

    static_dir = Path(__file__).resolve().parents[2] / 'web' / 'dist'
    if static_dir.is_dir():
        assets = static_dir / 'assets'
        if assets.is_dir():
            app.mount('/assets', StaticFiles(directory=assets), name='assets')

        @app.get('/{path:path}', include_in_schema=False)
        def frontend(path: str):
            if path.startswith('api/') or path == 'api':
                return JSONResponse({'detail': 'Not found.'}, status_code=404)
            requested = (static_dir / path).resolve()
            if requested.is_relative_to(static_dir.resolve()) and requested.is_file():
                return FileResponse(requested)
            return FileResponse(static_dir / 'index.html')

    return app


app = create_app()
