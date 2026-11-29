import pytest
from fastapi.testclient import TestClient

from contextpilot.config import Settings
from contextpilot.main import create_app


class FakeTestProvider:
    """Explicit test-only injection; never shipped as an application provider."""
    def __init__(self):
        self.contexts = []
        self.closed = False

    async def stream(self, messages):
        self.contexts.append(messages)
        try:
            yield 'Hello '
            yield '**ContextPilot**.'
        finally:
            self.closed = True


@pytest.fixture
def provider():
    return FakeTestProvider()


@pytest.fixture
def app(tmp_path, provider):
    settings = Settings(
        _env_file=None, app_env='test', database_url='sqlite:///' + str(tmp_path / 'test.db'),
        app_origin='http://testserver', llm_api_key='test-only-key', llm_model='test-model',
    )
    return create_app(settings, provider)


@pytest.fixture
def client(app):
    with TestClient(app, headers={'X-ContextPilot-Request': '1', 'Origin': 'http://testserver'}) as client:
        yield client


def register(client, email='alice@example.com'):
    response = client.post('/api/auth/register', json={'email': email, 'password': 'safe-password-123', 'display_name': 'Alice'})
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
def signed_in(client):
    register(client)
    return client

