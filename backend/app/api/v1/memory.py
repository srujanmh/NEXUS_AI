from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Any

from app.core.database import get_db
from app.api.v1.auth import get_current_user
from app.models.user import User
from app.models.memory import Memory
from app.schemas.memory import MemoryCreate, MemoryOut, MemoryQueryRequest
from app.services.memory_service import MemoryService

router = APIRouter()


@router.get("", response_model=List[MemoryOut])
def get_memories(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> Any:
    """Retrieve all long-term memory facts stored for the current user."""
    memories = (
        db.query(Memory)
        .filter(Memory.user_id == current_user.id)
        .order_by(Memory.created_at.desc())
        .all()
    )
    return memories


@router.post("", response_model=MemoryOut, status_code=status.HTTP_201_CREATED)
async def create_memory(
    memory_in: MemoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Manually add a fact to the user's long-term memory store."""
    # Write to vector index
    vector_id = await MemoryService.add_memory(
        user_id=current_user.id, fact_text=memory_in.fact_text
    )

    # Save to PostgreSQL
    memory = Memory(
        user_id=current_user.id, fact_text=memory_in.fact_text, vector_id=vector_id
    )
    db.add(memory)
    db.commit()
    db.refresh(memory)
    return memory


@router.delete("/{memory_id}", status_code=status.HTTP_200_OK)
async def delete_memory(
    memory_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Remove a fact from long-term memory."""
    memory = (
        db.query(Memory)
        .filter(Memory.id == memory_id, Memory.user_id == current_user.id)
        .first()
    )
    if not memory:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Memory fact not found."
        )
    # Remove from vector index
    await MemoryService.delete_memory(
        user_id=current_user.id, vector_id=memory.vector_id
    )

    # Remove from DB
    db.delete(memory)
    db.commit()
    return {"detail": "Memory deleted successfully."}


@router.post("/search")
async def search_memories(
    query_in: MemoryQueryRequest, current_user: User = Depends(get_current_user)
) -> Any:
    """Semantically search long-term memory records for relevant facts."""
    results = await MemoryService.get_relevant_memories(
        user_id=current_user.id, query=query_in.query, limit=query_in.limit
    )
    return results


@router.post("/extract/{chat_id}", status_code=status.HTTP_200_OK)
async def extract_memories(
    chat_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Trigger the memory extraction scanner for the specified chat conversation."""
    await MemoryService.extract_memories_from_chat(
        chat_id=chat_id, user_id=current_user.id, db=db
    )
    return {"detail": "Background memory extraction complete."}
