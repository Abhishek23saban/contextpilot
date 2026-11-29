from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import LoginSession, User
from .schemas import LoginBody, RegisterBody, SettingsBody
from .security import (
    COOKIE_NAME, check_auth_rate, create_login, current_user, db_session,
    password_hasher, token_hash, verify_password,
)
from .views import user_view

router = APIRouter()


@router.post('/auth/register', status_code=201, dependencies=[Depends(check_auth_rate)])
def register(body: RegisterBody, request: Request, response: Response, db: Session = Depends(db_session)):
    user = User(
        email=str(body.email).lower(), display_name=body.display_name,
        password_hash=password_hasher.hash(body.password),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'An account with this email already exists.') from None
    create_login(request, response, db, user)
    return user_view(user)


@router.post('/auth/login', dependencies=[Depends(check_auth_rate)])
def login(body: LoginBody, request: Request, response: Response, db: Session = Depends(db_session)):
    user = db.scalar(select(User).where(User.email == str(body.email).lower()))
    stored = user.password_hash if user else request.app.state.dummy_password_hash
    if not verify_password(stored, body.password) or user is None:
        raise HTTPException(401, 'Email or password is incorrect.')
    if password_hasher.check_needs_rehash(user.password_hash):
        user.password_hash = password_hasher.hash(body.password)
    create_login(request, response, db, user)
    return user_view(user)


@router.post('/auth/logout', status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(db_session)):
    token = request.cookies.get(COOKIE_NAME)
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE_NAME, path='/', httponly=True, secure=request.app.state.settings.cookie_secure, samesite='lax')


@router.get('/auth/me')
def me(user: User = Depends(current_user)):
    return user_view(user)


@router.patch('/settings')
def update_settings(body: SettingsBody, user: User = Depends(current_user), db: Session = Depends(db_session)):
    for key, value in body.model_dump(exclude_none=True).items():
        setattr(user, key, value)
    db.commit()
    return user_view(user)

