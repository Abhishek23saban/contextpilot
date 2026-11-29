"""Explicit response serialization prevents accidental password/session disclosure."""


def timestamp(value):
    return value.isoformat(timespec='microseconds') + 'Z'


def user_view(user):
    return {
        'id': user.id, 'email': user.email, 'display_name': user.display_name,
        'settings': {'theme': user.theme, 'response_style': user.response_style},
    }


def conversation_view(conversation):
    return {
        'id': conversation.id, 'title': conversation.title,
        'created_at': timestamp(conversation.created_at),
        'updated_at': timestamp(conversation.updated_at),
    }


def message_view(message):
    return {
        'id': message.id, 'conversation_id': message.conversation_id,
        'role': message.role, 'content': message.content, 'status': message.status,
        'created_at': timestamp(message.created_at),
    }
