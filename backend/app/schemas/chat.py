from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class MessageBase(BaseModel):
    role: str  # 'user', 'assistant', 'system'
    content: str


class MessageCreate(MessageBase):
    pass


class MessageOut(MessageBase):
    id: str
    tokens_used: int
    created_at: datetime

    class Config:
        from_attributes = True


class ChatBase(BaseModel):
    title: str


class ChatCreate(ChatBase):
    pass


class ChatOut(ChatBase):
    id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ChatWithMessagesOut(ChatOut):
    messages: List[MessageOut] = []

    class Config:
        from_attributes = True


class ChatStreamRequest(BaseModel):
    message: str
    provider: Optional[str] = "openai"
    model: Optional[str] = None
