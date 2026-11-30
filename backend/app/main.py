"""
FastAPI application entry point for SHILPI.
"""
import logging
import traceback
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from app.config import settings
from app.database import init_db, AsyncSessionLocal
from app.models.telemetry import ErrorLog
from app.api import auth, changes, voice, dashboard, websocket, materials, admin_telemetry

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

limiter = Limiter(key_func=get_remote_address)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting SHILPI ChangeOrder & Materials API...")
    await init_db()
    yield
    logger.info("Shutting down SHILPI...")


app = FastAPI(
    title="SHILPI Voice ChangeOrder API",
    description="Voice-first change order approval & materials shop platform for interior design studios",
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.DEBUG else None,
    redoc_url="/api/redoc" if settings.DEBUG else None,
)

# Rate limiting
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# Security headers middleware
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "microphone=(self)"
    return response


# API Routes
app.include_router(auth.router, prefix="/api")
app.include_router(changes.router, prefix="/api")
app.include_router(voice.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(materials.router, prefix="/api")
app.include_router(admin_telemetry.router, prefix="/api")
app.include_router(websocket.router)


@app.get("/api/health")
async def health():
    return {"status": "ok", "product": "SHILPI", "version": "2.0.0"}


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.url.path}: {exc}", exc_info=True)
    try:
        async with AsyncSessionLocal() as db:
            db.add(ErrorLog(
                source="backend",
                severity="error",
                path=str(request.url.path)[:200],
                message=str(exc)[:1000],
                stack_trace=traceback.format_exc()[:4000],
            ))
            await db.commit()
    except Exception:
        pass
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})
