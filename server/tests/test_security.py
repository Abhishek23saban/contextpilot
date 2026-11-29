from datetime import timedelta

from sqlalchemy import select

from contextpilot.models import LoginSession, User, utcnow
from contextpilot.security import token_hash
from conftest import register


def test_passwords_and_sessions_are_hashed_and_revoked(client, app):
    body = register(client)
    assert 'password' not in str(body)
    token = client.cookies.get('contextpilot_session')
    with app.state.session_factory() as db:
        user = db.scalar(select(User))
        assert user.password_hash.startswith('$argon2')
        login = db.get(LoginSession, token_hash(token))
        assert login and login.token_hash != token
    response = client.post('/api/auth/logout')
    assert response.status_code == 204
    client.cookies.set('contextpilot_session', token)
    assert client.get('/api/auth/me').status_code == 401


def test_identity_switch_rotates_server_session(client):
    register(client)
    old = client.cookies.get('contextpilot_session')
    register(client, 'bob@example.com')
    assert client.cookies.get('contextpilot_session') != old
    client.cookies.clear()
    client.cookies.set('contextpilot_session', old)
    assert client.get('/api/auth/me').status_code == 401


def test_expired_session_is_rejected(signed_in, app):
    with app.state.session_factory() as db:
        login = db.scalar(select(LoginSession))
        login.expires_at = utcnow() - timedelta(seconds=1)
        db.commit()
    assert signed_in.get('/api/auth/me').status_code == 401


def test_cookie_flags_and_csrf_protection(client):
    response = client.post('/api/auth/register', json={'email': 'alice@example.com', 'password': 'safe-password-123', 'display_name': 'Alice'})
    cookie = response.headers['set-cookie'].lower()
    assert 'httponly' in cookie and 'samesite=lax' in cookie
    assert client.post('/api/auth/logout', headers={'Origin': 'https://evil.example'}).status_code == 403
    assert client.post('/api/auth/logout', headers={'X-ContextPilot-Request': ''}).status_code == 403
    assert client.post('/api/auth/logout', headers={'Sec-Fetch-Site': 'cross-site'}).status_code == 403


def test_failed_login_is_generic_and_validation_does_not_echo_password(client):
    register(client)
    for email in ['alice@example.com', 'missing@example.com']:
        response = client.post('/api/auth/login', json={'email': email, 'password': 'wrong-password'})
        assert response.status_code == 401
        assert response.json()['detail'] == 'Email or password is incorrect.'
    response = client.post('/api/auth/register', json={'email': 'bad', 'password': 'secret', 'display_name': ''})
    assert response.status_code == 422
    assert 'secret' not in response.text


def test_auth_rate_limit(client):
    for _ in range(20):
        client.post('/api/auth/login', json={'email': 'invalid'})
    response = client.post('/api/auth/login', json={'email': 'invalid'})
    assert response.status_code == 429
    assert 'retry-after' in response.headers


def test_user_cannot_access_another_users_data(client):
    register(client)
    conversation = client.post('/api/conversations', json={'title': 'Private notes'}).json()
    client.patch('/api/settings', json={'theme': 'dark'})
    register(client, 'bob@example.com')
    assert client.get('/api/conversations').json() == []
    assert client.get('/api/auth/me').json()['settings']['theme'] == 'system'
    base = '/api/conversations/' + conversation['id']
    assert client.get(base + '/messages').status_code == 404
    assert client.get(base + '/export').status_code == 404
    assert client.patch(base, json={'title': 'Stolen'}).status_code == 404
    assert client.delete(base).status_code == 404
    assert client.post(base + '/messages', json={'content': 'Hi', 'request_id': '25c6c1f2-d560-4fae-a032-bd5f2f105e64'}).status_code == 404
    assert client.post(base + '/retry', json={'request_id': '25c6c1f2-d560-4fae-a032-bd5f2f105e64'}).status_code == 404


def test_settings_and_search_persist(signed_in):
    assert signed_in.patch('/api/settings', json={'theme': 'dark', 'response_style': 'concise'}).status_code == 200
    assert signed_in.patch('/api/settings', json={'theme': None}).json()['settings']['theme'] == 'dark'
    conversation = signed_in.post('/api/conversations', json={'title': 'Budget 20%'}).json()
    assert len(signed_in.get('/api/conversations?q=20%25').json()) == 1
    assert signed_in.get('/api/conversations?q=20_').json() == []
    assert signed_in.get('/api/auth/me').json()['settings'] == {'theme': 'dark', 'response_style': 'concise'}
    assert signed_in.delete('/api/conversations/' + conversation['id']).status_code == 204


def test_oversized_body_rejected_before_parsing(client):
    response = client.post('/api/auth/login', content='x' * 65537, headers={'Content-Type': 'application/json'})
    assert response.status_code == 413
