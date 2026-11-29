import asyncio
import json
from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4

from sqlalchemy import select

from contextpilot.conversations import generation_response, prepare_generation
from contextpilot.models import Conversation, Generation, Message, User, utcnow
from contextpilot.provider import ProviderError


def events(response):
    result = []
    for frame in response.text.strip().split('\n\n'):
        lines = frame.splitlines()
        result.append((lines[0].removeprefix('event: '), json.loads(lines[1].removeprefix('data: '))))
    return result


def new_conversation(client):
    return client.post('/api/conversations', json={}).json()['id']


def send(client, conversation, content='Hello', request_id=None):
    return client.post(f'/api/conversations/{conversation}/messages', json={'content': content, 'request_id': str(request_id or uuid4())})


def test_stream_persists_and_builds_conversation_context(signed_in, provider):
    conversation = new_conversation(signed_in)
    response = send(signed_in, conversation)
    assert response.status_code == 200
    assert response.headers['content-type'].startswith('text/event-stream')
    assert [event[0] for event in events(response)] == ['start', 'delta', 'delta', 'done']
    messages = signed_in.get(f'/api/conversations/{conversation}/messages').json()
    assert [m['role'] for m in messages] == ['user', 'assistant']
    assert messages[-1]['content'] == 'Hello **ContextPilot**.'
    assert messages[-1]['status'] == 'complete'
    send(signed_in, conversation, 'Continue')
    assert [m['role'] for m in provider.contexts[-1]] == ['system', 'user', 'assistant', 'user']
    assert signed_in.get('/api/conversations').json()[0]['title'] == 'Hello'
    export = signed_in.get(f'/api/conversations/{conversation}/export')
    assert '# Hello' in export.text and 'Hello **ContextPilot**.' in export.text


def test_retry_and_repeated_request_ids_do_not_duplicate_user_turn(signed_in, app):
    conversation = new_conversation(signed_in)
    first_id, retry_id = str(uuid4()), str(uuid4())
    assert send(signed_in, conversation, request_id=first_id).status_code == 200
    assert send(signed_in, conversation, request_id=first_id).status_code == 409
    response = signed_in.post(f'/api/conversations/{conversation}/retry', json={'request_id': retry_id})
    assert response.status_code == 200
    assert signed_in.post(f'/api/conversations/{conversation}/retry', json={'request_id': retry_id}).status_code == 409
    messages = signed_in.get(f'/api/conversations/{conversation}/messages').json()
    assert len(messages) == 2
    assert messages[0]['role'] == 'user'
    # The old generation key remains even though its assistant was replaced.
    assert send(signed_in, conversation, request_id=first_id).status_code == 409
    with app.state.session_factory() as db:
        assert len(db.scalars(select(Generation)).all()) == 2


def test_provider_errors_are_honest_and_partial_text_is_persisted(signed_in, app):
    class BrokenTestProvider:
        async def stream(self, _messages):
            yield 'Partial text'
            raise ProviderError('Provider is unavailable.')
    app.state.provider = BrokenTestProvider()
    conversation = new_conversation(signed_in)
    result = events(send(signed_in, conversation))
    assert result[-1][0] == 'error'
    assert result[-1][1]['message']['content'] == 'Partial text'
    messages = signed_in.get(f'/api/conversations/{conversation}/messages').json()
    assert messages[-1]['status'] == 'error'


def test_empty_provider_reply_is_error(signed_in, app):
    class EmptyTestProvider:
        async def stream(self, _messages):
            if False:
                yield ''
    app.state.provider = EmptyTestProvider()
    result = events(send(signed_in, new_conversation(signed_in)))
    assert result[-1][0] == 'error'
    assert 'empty reply' in result[-1][1]['detail']


def test_missing_configuration_rejects_before_any_messages_are_written(signed_in, app):
    from pydantic import SecretStr
    app.state.settings.llm_api_key = SecretStr('')
    conversation = new_conversation(signed_in)
    assert send(signed_in, conversation).status_code == 503
    assert signed_in.get(f'/api/conversations/{conversation}/messages').json() == []


def test_cancel_closes_upstream_and_persists_partial_reply(signed_in, app, provider):
    conversation_id = new_conversation(signed_in)
    request_id = str(uuid4())
    request = SimpleNamespace(app=app, cookies=signed_in.cookies)
    with app.state.session_factory() as db:
        user = db.scalar(select(User))
        conversation = db.get(Conversation, conversation_id)
        user_message, assistant, context = prepare_generation(request, db, user, conversation, request_id, 'Hello')
        response = generation_response(request, user, conversation_id, request_id, user_message, assistant, context)

    async def disconnect():
        iterator = response.body_iterator
        assert 'event: start' in await anext(iterator)
        assert 'Hello ' in await anext(iterator)
        await iterator.aclose()
    asyncio.run(disconnect())
    assert provider.closed
    messages = signed_in.get(f'/api/conversations/{conversation_id}/messages').json()
    assert messages[-1]['content'] == 'Hello '
    assert messages[-1]['status'] == 'cancelled'
    assert signed_in.post(f'/api/conversations/{conversation_id}/retry', json={'request_id': str(uuid4())}).status_code == 200


def test_concurrent_generation_is_rejected_and_expired_lease_recovers(signed_in, app):
    conversation_id = new_conversation(signed_in)
    with app.state.session_factory() as db:
        conversation = db.get(Conversation, conversation_id)
        conversation.active_request_id = str(uuid4())
        conversation.active_until = utcnow() + timedelta(seconds=90)
        orphan = Message(conversation_id=conversation_id, role='assistant', content='', status='streaming')
        db.add(orphan)
        db.commit()
    assert send(signed_in, conversation_id).status_code == 409
    assert signed_in.delete(f'/api/conversations/{conversation_id}').status_code == 409
    with app.state.session_factory() as db:
        db.get(Conversation, conversation_id).active_until = utcnow() - timedelta(seconds=1)
        db.commit()
    messages = signed_in.get(f'/api/conversations/{conversation_id}/messages').json()
    assert messages[0]['status'] == 'error'
    assert send(signed_in, conversation_id).status_code == 200


def test_session_revocation_stops_an_existing_stream(signed_in, app):
    conversation_id = new_conversation(signed_in)
    request_id = str(uuid4())
    request = SimpleNamespace(app=app, cookies=dict(signed_in.cookies))
    with app.state.session_factory() as db:
        user = db.scalar(select(User))
        conversation = db.get(Conversation, conversation_id)
        user_message, assistant, context = prepare_generation(request, db, user, conversation, request_id, 'Hello')
        response = generation_response(request, user, conversation_id, request_id, user_message, assistant, context)
    signed_in.post('/api/auth/logout')

    async def consume():
        return [event async for event in response.body_iterator]
    result = asyncio.run(consume())
    assert len(result) == 1  # start only; no token is sent after the revoked-session check.
    with app.state.session_factory() as db:
        message = db.get(Message, assistant.id)
        assert message.status == 'cancelled'


def test_delete_cascades_messages_and_generation_records(signed_in, app):
    conversation_id = new_conversation(signed_in)
    send(signed_in, conversation_id)
    assert signed_in.delete(f'/api/conversations/{conversation_id}').status_code == 204
    with app.state.session_factory() as db:
        assert db.scalars(select(Message)).all() == []
        assert db.scalars(select(Generation)).all() == []
