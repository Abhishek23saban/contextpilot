import hashlib
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .models import LoginSession, User, utcnow

COOKIE_NAME = 'contextpilot_session'
password_hasher = PasswordHasher()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def db_session(request: Request):
    with request.app.state.session_factory() as db:
        yield db


def current_user(request: Request, db: Session = Depends(db_session)) -> User:
    token = request.cookies.get(COOKIE_NAME, '')
    if not token or len(token) > 200:
        raise HTTPException(401, 'Please sign in to continue.')
    login = db.get(LoginSession, token_hash(token))
    if login is None or login.expires_at <= utcnow():
        raise HTTPException(401, 'Your session has expired. Please sign in again.')
    user = db.get(User, login.user_id)
    if user is None:
        raise HTTPException(401, 'Please sign in to continue.')
    return user


def check_write_request(request: Request):
    if request.method in {'GET', 'HEAD', 'OPTIONS'}:
        return
    if request.headers.get('X-ContextPilot-Request') != '1':
        raise HTTPException(403, 'Missing request protection header.')
    origin = request.headers.get('origin')
    if origin is not None and origin != request.app.state.settings.app_origin:
        raise HTTPException(403, 'This request origin is not allowed.')
    if request.headers.get('sec-fetch-site') == 'cross-site':
        raise HTTPException(403, 'Cross-site requests are not allowed.')


def create_login(request: Request, response: Response, db: Session, user: User):
    settings = request.app.state.settings
    old = request.cookies.get(COOKIE_NAME)
    if old:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(old)))
    db.execute(delete(LoginSession).where(LoginSession.expires_at < utcnow()))
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(
        token_hash=token_hash(token), user_id=user.id,
        expires_at=utcnow() + timedelta(days=settings.session_days),
    ))
    db.commit()
    response.set_cookie(
        COOKIE_NAME, token, max_age=settings.session_days * 86400,
        httponly=True, secure=settings.cookie_secure, samesite='lax', path='/',
    )


def verify_password(stored_hash: str, password: str) -> bool:
    try:
        return password_hasher.verify(stored_hash, password)
    except (VerificationError, InvalidHashError):
        return False


class RateLimiter:
    """Bounded, per-process throttling. Replace with shared Redis limits at scale."""
    def __init__(self):
        self.entries: dict[str, deque] = defaultdict(deque)
        self.lock = threading.Lock()

    def check(self, key: str, limit: int, window: int):
        now = time.monotonic()
        with self.lock:
            # Bound memory under many client addresses without discarding live buckets.
            if len(self.entries) >= 10000:
                for stale in [k for k, q in self.entries.items() if not q or q[-1] < now - 3600]:
                    self.entries.pop(stale, None)
                if key not in self.entries and len(self.entries) >= 10000:
                    raise HTTPException(429, 'Server is busy. Please try again later.', headers={'Retry-After': '60'})
            bucket = self.entries[key]
            while bucket and bucket[0] <= now - window:
                bucket.popleft()
            if len(bucket) >= limit:
                retry = max(1, int(window - (now - bucket[0])))
                raise HTTPException(429, 'Too many requests. Please try again shortly.', headers={'Retry-After': str(retry)})
            bucket.append(now)


def check_auth_rate(request: Request):
    # Never trust arbitrary X-Forwarded-For headers here.
    host = request.client.host if request.client else 'unknown'
    request.app.state.limiter.check('auth:' + host, 20, 900)

