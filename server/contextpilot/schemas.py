from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterBody(BaseModel):
    email: EmailStr = Field(max_length=254)
    password: str = Field(min_length=12, max_length=128)
    display_name: str = Field(min_length=1, max_length=80)

    @field_validator('display_name')
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Please enter your name.')
        return value


class LoginBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class SettingsBody(BaseModel):
    theme: Literal['light', 'dark', 'system'] | None = None
    response_style: Literal['balanced', 'concise', 'detailed'] | None = None


class ConversationBody(BaseModel):
    title: str = Field(default='New conversation', min_length=1, max_length=120)

    @field_validator('title')
    @classmethod
    def clean_title(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Title cannot be empty.')
        return value


class MessageBody(BaseModel):
    content: str = Field(min_length=1, max_length=12000)
    request_id: UUID

    @field_validator('content')
    @classmethod
    def clean_content(cls, value):
        if not value.strip():
            raise ValueError('Message cannot be empty.')
        return value.strip()


class RetryBody(BaseModel):
    request_id: UUID

