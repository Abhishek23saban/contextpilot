import asyncio
import json
import logging
import time
from contextlib import aclosing
from datetime import timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy import delete, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import Conversation, Generation, LoginSession, Message, User, utcnow
from .provider import ProviderError, build_context
from .schemas import ConversationBody, MessageBody, RetryBody
from .security import COOKIE_NAME, current_user, db_session, token_hash
from .views import conversation_view, message_view

router = APIRouter(prefix='/conversations')
logger = logging.getLogger(__name__)


def owned_conversation(db: Session, conversation_id: UUID, user: User) -> Conversation:
    conversation = db.scalar(select(Conversation).where(
        Conversation.id == str(conversation_id), Conversation.user_id == user.id,
    ))
    if conversation is None:
        # A different user's identifier is indistinguishable from a nonexistent one.
        raise HTTPException(404, 'Conversation not found.')
    return conversation


def recover_expired_stream(db: Session, conversation: Conversation):
    if conversation.active_request_id and conversation.active_until and conversation.active_until <= utcnow():
        result = db.execute(update(Conversation).where(
            Conversation.id == conversation.id,
            Conversation.active_request_id == conversation.active_request_id,
            Conversation.active_until <= utcnow(),
        ).values(active_request_id=None, active_until=None))
        if result.rowcount:
            db.execute(update(Message).where(
                Message.conversation_id == conversation.id, Message.status == 'streaming',
            ).values(status='error'))
            db.commit()
            db.refresh(conversation)


@router.get('')
def list_conversations(q: str = Query(default='', max_length=200), user: User = Depends(current_user), db: Session = Depends(db_session)):
    query = select(Conversation).where(Conversation.user_id == user.id)
    if q.strip():
        # Escape wildcard characters so search treats user text literally.
        escaped = q.strip().replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
        query = query.where(Conversation.title.ilike('%' + escaped + '%', escape='\\'))
    rows = db.scalars(query.order_by(Conversation.updated_at.desc()).limit(100)).all()
    return [conversation_view(row) for row in rows]


@router.post('', status_code=201)
def create_conversation(body: ConversationBody, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = Conversation(user_id=user.id, title=body.title)
    db.add(conversation)
    db.commit()
    return conversation_view(conversation)


@router.patch('/{conversation_id}')
def rename_conversation(conversation_id: UUID, body: ConversationBody, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = owned_conversation(db, conversation_id, user)
    conversation.title = body.title
    conversation.updated_at = utcnow()
    db.commit()
    return conversation_view(conversation)


@router.delete('/{conversation_id}', status_code=204)
def delete_conversation(conversation_id: UUID, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = owned_conversation(db, conversation_id, user)
    recover_expired_stream(db, conversation)
    result = db.execute(delete(Conversation).where(
        Conversation.id == conversation.id, Conversation.user_id == user.id,
        Conversation.active_request_id.is_(None),
    ))
    if not result.rowcount:
        db.rollback()
        raise HTTPException(409, 'Stop the current reply before deleting this conversation.')
    db.commit()


def ordered_messages(db, conversation_id):
    return db.scalars(select(Message).where(Message.conversation_id == conversation_id).order_by(Message.created_at, Message.id)).all()


@router.get('/{conversation_id}/messages')
def get_messages(conversation_id: UUID, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = owned_conversation(db, conversation_id, user)
    recover_expired_stream(db, conversation)
    return [message_view(row) for row in ordered_messages(db, conversation.id)]


@router.get('/{conversation_id}/export')
def export_conversation(conversation_id: UUID, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = owned_conversation(db, conversation_id, user)
    messages = ordered_messages(db, conversation.id)
    parts = ['# ' + conversation.title.replace('\n', ' '), '']
    for message in messages:
        parts.extend(['## ' + ('You' if message.role == 'user' else 'ContextPilot'), '', message.content, ''])
        if message.status != 'complete':
            parts.extend(['_Reply status: ' + message.status + '_', ''])
    return Response('\n'.join(parts), media_type='text/markdown', headers={
        'Content-Disposition': f'attachment; filename="contextpilot-{conversation.id}.md"',
    })


def prepare_generation(request, db, user, conversation, request_id, content=None):
    settings = request.app.state.settings
    if not settings.llm_configured:
        raise HTTPException(503, 'AI is not configured. Add LLM_API_KEY and LLM_MODEL to the server environment and restart.')
    request.app.state.limiter.check('generate:' + user.id, 60, 3600)
    now = utcnow()
    # The conditional UPDATE is the lock. It works across workers, unlike a Python mutex.
    locked = db.execute(update(Conversation).where(
        Conversation.id == conversation.id, Conversation.user_id == user.id,
        or_(Conversation.active_request_id.is_(None), Conversation.active_until <= now),
    ).values(active_request_id=request_id, active_until=now + timedelta(seconds=settings.stream_timeout_seconds + 10)))
    if not locked.rowcount:
        db.rollback()
        raise HTTPException(409, 'A reply is already being generated. Stop it or wait for completion.')
    db.execute(update(Message).where(
        Message.conversation_id == conversation.id, Message.status == 'streaming',
    ).values(status='error'))
    db.add(Generation(user_id=user.id, conversation_id=conversation.id, request_id=request_id))
    try:
        # Flush the uniqueness check before changing any existing assistant reply.
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'This request was already submitted. Reload the conversation to see its result.') from None
    previous = ordered_messages(db, conversation.id)
    if content is None:
        if not previous:
            db.rollback()
            raise HTTPException(409, 'Send a message before retrying.')
        if previous[-1].role == 'assistant':
            db.delete(previous.pop())
        if not previous or previous[-1].role != 'user':
            db.rollback()
            raise HTTPException(409, 'There is no user message to retry.')
        user_message = previous[-1]
    else:
        user_message = Message(conversation_id=conversation.id, role='user', content=content, created_at=now)
        db.add(user_message)
        previous.append(user_message)
        if conversation.title == 'New conversation':
            conversation.title = content.splitlines()[0][:80]
    assistant = Message(conversation_id=conversation.id, role='assistant', content='', status='streaming', created_at=now + timedelta(microseconds=1))
    db.add(assistant)
    conversation.updated_at = now
    db.commit()
    context = build_context(previous, user.response_style, settings.max_context_characters)
    return user_message, assistant, context


def sse(event: str, payload: dict) -> str:
    return 'event: ' + event + '\ndata: ' + json.dumps(payload, ensure_ascii=False) + '\n\n'


def generation_response(request, user, conversation_id, request_id, user_message, assistant, context):
    factory = request.app.state.session_factory
    provider = request.app.state.provider
    settings = request.app.state.settings
    session_hash = token_hash(request.cookies.get(COOKIE_NAME, ''))
    initial_user = message_view(user_message)
    initial_assistant = message_view(assistant)
    assistant_id = assistant.id
    owner_id = user.id

    def persist(content, status):
        # Deliberately synchronous and short: cancellation cannot interrupt this commit.
        with factory() as db:
            conversation = db.get(Conversation, conversation_id)
            message = db.get(Message, assistant_id)
            if not conversation or conversation.user_id != owner_id or not message:
                return {**initial_assistant, 'content': content, 'status': status}
            if conversation.active_request_id != request_id:
                return message_view(message)
            message.content = content
            message.status = status
            conversation.updated_at = utcnow()
            conversation.active_request_id = None
            conversation.active_until = None
            db.commit()
            return message_view(message)

    async def events():
        chunks = []
        size = 0
        persisted = False
        last_session_check = 0.0
        try:
            yield sse('start', {'user_message': initial_user, 'assistant_message': initial_assistant})
            async with asyncio.timeout(settings.stream_timeout_seconds):
                async with aclosing(provider.stream(context)) as stream:
                    async for chunk in stream:
                        now = time.monotonic()
                        if now - last_session_check >= 1:
                            with factory() as db:
                                login = db.get(LoginSession, session_hash)
                                if login is None or login.expires_at <= utcnow():
                                    return
                            last_session_check = now
                        if not isinstance(chunk, str):
                            raise ProviderError('The AI provider returned an invalid response.')
                        size += len(chunk)
                        if size > 64000:
                            raise ProviderError('The reply exceeded the response limit. Try a more focused question.')
                        chunks.append(chunk)
                        yield sse('delta', {'text': chunk})
            content = ''.join(chunks)
            if not content.strip():
                raise ProviderError('The AI provider returned an empty reply. Please retry.')
            final = persist(content, 'complete')
            persisted = True
            yield sse('done', {'message': final})
        except asyncio.CancelledError:
            raise
        except (ProviderError, TimeoutError) as exc:
            detail = str(exc) if isinstance(exc, ProviderError) else 'The reply took too long. Please retry.'
            final = persist(''.join(chunks), 'error')
            persisted = True
            yield sse('error', {'detail': detail, 'message': final})
        except Exception:
            # Log a fixed message; upstream exceptions can contain secrets or user data.
            logger.error('Chat generation failed unexpectedly; request_id=%s', request_id)
            final = persist(''.join(chunks), 'error')
            persisted = True
            yield sse('error', {'detail': 'The reply could not be completed. Please retry.', 'message': final})
        finally:
            if not persisted:
                persist(''.join(chunks), 'cancelled')

    return StreamingResponse(events(), media_type='text/event-stream', headers={
        'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no',
    })


@router.post('/{conversation_id}/messages')
async def send_message(conversation_id: UUID, body: MessageBody, request: Request, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = owned_conversation(db, conversation_id, user)
    request_id = str(body.request_id)
    user_message, assistant, context = prepare_generation(request, db, user, conversation, request_id, body.content)
    return generation_response(request, user, conversation.id, request_id, user_message, assistant, context)


@router.post('/{conversation_id}/retry')
async def retry_message(conversation_id: UUID, body: RetryBody, request: Request, user: User = Depends(current_user), db: Session = Depends(db_session)):
    conversation = owned_conversation(db, conversation_id, user)
    request_id = str(body.request_id)
    user_message, assistant, context = prepare_generation(request, db, user, conversation, request_id)
    return generation_response(request, user, conversation.id, request_id, user_message, assistant, context)

