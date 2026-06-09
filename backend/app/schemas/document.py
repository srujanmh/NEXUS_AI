from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class DocumentOut(BaseModel):
    id: str
    filename: str
    file_type: str
    file_size: int
    created_at: datetime

    class Config:
        from_attributes = True


class RAGQueryRequest(BaseModel):
    query: str
    document_id: Optional[str] = None  # Optional specific document filter
    provider: Optional[str] = "openai"
    model: Optional[str] = None
