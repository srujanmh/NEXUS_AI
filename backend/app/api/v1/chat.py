from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Any
import json
import asyncio

from app.core.database import get_db, SessionLocal
from app.api.v1.auth import get_current_user
from app.models.user import User
from app.models.chat import Chat
from app.models.message import Message
from app.schemas.chat import ChatCreate, ChatOut, ChatWithMessagesOut, ChatStreamRequest
from app.services.llm_service import LLMService

router = APIRouter()


@router.post("", response_model=ChatOut, status_code=status.HTTP_201_CREATED)
def create_chat(
    chat_in: ChatCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Create a new chat session for the current user."""
    chat = Chat(title=chat_in.title, user_id=current_user.id)
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return chat


@router.get("", response_model=List[ChatOut])
def list_chats(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> Any:
    """List all chat sessions for the current user."""
    chats = (
        db.query(Chat)
        .filter(Chat.user_id == current_user.id)
        .order_by(Chat.created_at.desc())
        .all()
    )
    return chats


@router.get("/{chat_id}", response_model=ChatWithMessagesOut)
def get_chat(
    chat_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Get chat session details including full message history."""
    chat = (
        db.query(Chat)
        .filter(Chat.id == chat_id, Chat.user_id == current_user.id)
        .first()
    )
    if not chat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found."
        )
    return chat


@router.delete("/{chat_id}", status_code=status.HTTP_200_OK)
def delete_chat(
    chat_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Delete a chat session."""
    chat = (
        db.query(Chat)
        .filter(Chat.id == chat_id, Chat.user_id == current_user.id)
        .first()
    )
    if not chat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found."
        )
    db.delete(chat)
    db.commit()
    return {"detail": "Chat deleted successfully."}


@router.put("/{chat_id}", response_model=ChatOut)
def update_chat_title(
    chat_id: str,
    chat_in: ChatCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Update a chat session title."""
    chat = (
        db.query(Chat)
        .filter(Chat.id == chat_id, Chat.user_id == current_user.id)
        .first()
    )
    if not chat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found."
        )
    chat.title = chat_in.title
    db.commit()
    db.refresh(chat)
    return chat


@router.post("/{chat_id}/stream")
async def stream_chat_response(
    chat_id: str,
    req_body: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    """
    Send a message to a chat session, streaming back the assistant response using SSE.
    """
    # Verify user owns the chat session
    # We open a db session here to verify ownership and store the user's message
    db = SessionLocal()
    try:
        chat = (
            db.query(Chat)
            .filter(Chat.id == chat_id, Chat.user_id == current_user.id)
            .first()
        )
        if not chat:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found."
            )

        # Save user message
        user_message = Message(chat_id=chat_id, role="user", content=req_body.message)
        db.add(user_message)
        db.commit()
        db.refresh(user_message)

        # Intercept image generation command
        if req_body.message.strip().startswith("/image "):
            from app.services.image_service import ImageService

            prompt = req_body.message.strip()[7:]

            async def image_event_generator():
                generator_db = SessionLocal()
                try:
                    loading_token = json.dumps(
                        {"token": "🎨 *Generating your image...*\n\n"}
                    )
                    yield f"data: {loading_token}\n\n"
                    await asyncio.sleep(0.01)

                    image_markdown = await ImageService.generate_image(prompt)
                    image_token = json.dumps({"token": image_markdown})
                    yield f"data: {image_token}\n\n"

                    assistant_message = Message(
                        chat_id=chat_id, role="assistant", content=image_markdown
                    )
                    generator_db.add(assistant_message)
                    generator_db.commit()

                    yield "data: [DONE]\n\n"
                except Exception as e:
                    yield f"data: {json.dumps({'error': str(e)})}\n\n"
                finally:
                    generator_db.close()

            return StreamingResponse(
                image_event_generator(), media_type="text/event-stream"
            )

        # Retrieve entire chat history for context
        history_msgs = (
            db.query(Message)
            .filter(Message.chat_id == chat_id)
            .order_by(Message.created_at.asc())
            .all()
        )
        formatted_messages = []
        for m in history_msgs:
            formatted_messages.append({"role": m.role, "content": m.content})
    finally:
        db.close()

    async def event_generator():
        # Open a fresh database session inside the generator to write the response once complete
        generator_db = SessionLocal()
        full_response_text = ""
        try:
            # Yield assistant stream
            async for token in LLMService.stream_chat(
                messages=formatted_messages,
                provider=req_body.provider,
                model=req_body.model,
            ):
                full_response_text += token
                # Yield in SSE format
                yield f"data: {json.dumps({'token': token})}\n\n"
                await asyncio.sleep(0.005)  # Subtle break for network control

            # Save assistant message
            if full_response_text:
                assistant_message = Message(
                    chat_id=chat_id, role="assistant", content=full_response_text
                )
                generator_db.add(assistant_message)
                generator_db.commit()

            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
        finally:
            generator_db.close()

    return StreamingResponse(event_generator(), media_type="text/event-stream")
