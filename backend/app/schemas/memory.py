from pydantic import BaseModel
from datetime import datetime
from typing import Optional


class MemoryCreate(BaseModel):
    fact_text: str


class MemoryOut(BaseModel):
    id: str
    fact_text: str
    vector_id: str
    created_at: datetime

    class Config:
        from_attributes = True


class MemoryQueryRequest(BaseModel):
    query: str
    limit: Optional[int] = 5
