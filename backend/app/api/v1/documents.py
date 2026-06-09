from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Any
import os
import shutil
import json
import asyncio

from app.core.database import get_db, SessionLocal
from app.core.config import settings
from app.api.v1.auth import get_current_user
from app.models.user import User
from app.models.document import Document
from app.models.chat import Chat
from app.models.message import Message
from app.schemas.document import DocumentOut, RAGQueryRequest
from app.services.rag_service import RAGService

router = APIRouter()

# Ensure upload directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)


@router.post("", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Upload a document (PDF, DOCX, TXT, MD), parse, chunk, embed, and index it."""
    # Check file extension
    ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
    if ext not in ["pdf", "docx", "txt", "md", "markdown"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload PDF, DOCX, TXT, or MD.",
        )

    # Save file to upload directory
    safe_filename = f"{current_user.id}_{uuid_filename(file.filename)}"
    file_path = os.path.join(settings.UPLOAD_DIR, safe_filename)

    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save file: {str(e)}",
        )

    # Calculate file size
    file_size = os.path.getsize(file_path)

    # Create document record
    db_doc = Document(
        user_id=current_user.id,
        filename=file.filename,
        file_path=file_path,
        file_type=ext,
        file_size=file_size,
    )
    db.add(db_doc)
    db.commit()
    db.refresh(db_doc)

    # Index in ChromaDB (RAG)
    try:
        chunks_indexed = await RAGService.process_and_index_document(
            user_id=current_user.id,
            doc_id=db_doc.id,
            file_path=file_path,
            filename=file.filename,
            file_type=ext,
        )
        if chunks_indexed == 0:
            # Delete if parsing extracted nothing
            db.delete(db_doc)
            db.commit()
            if os.path.exists(file_path):
                os.remove(file_path)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Document contained no indexable text.",
            )
    except Exception as e:
        db.delete(db_doc)
        db.commit()
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error indexing document: {str(e)}",
        )

    return db_doc


@router.get("", response_model=List[DocumentOut])
def list_documents(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
) -> Any:
    """List all documents uploaded by the current user."""
    documents = (
        db.query(Document)
        .filter(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
        .all()
    )
    return documents


@router.delete("/{doc_id}", status_code=status.HTTP_200_OK)
async def delete_document(
    doc_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Any:
    """Delete document and its indexes from database, disk, and vector store."""
    doc = (
        db.query(Document)
        .filter(Document.id == doc_id, Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document not found."
        )

    # Delete index from ChromaDB
    await RAGService.delete_document_index(user_id=current_user.id, doc_id=doc_id)

    # Delete file from disk
    if os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except Exception:
            pass

    # Delete from DB
    db.delete(doc)
    db.commit()
    return {"detail": "Document deleted successfully."}


@router.post("/query/{chat_id}")
async def query_rag(
    chat_id: str,
    req_body: RAGQueryRequest,
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    """
    Perform a RAG search across documents and stream the response to the specified chat session.
    Yields the sources first, and then the generated token stream.
    """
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

        # Save user query message
        user_msg = Message(chat_id=chat_id, role="user", content=req_body.query)
        db.add(user_msg)
        db.commit()

        # Gather previous messages for context (excluding the user's latest query since we prepend system prompt)
        history_msgs = (
            db.query(Message)
            .filter(Message.chat_id == chat_id)
            .order_by(Message.created_at.asc())
            .all()[:-1]
        )
        formatted_history = [
            {"role": m.role, "content": m.content} for m in history_msgs
        ]

        # Append user query to format history
        formatted_history.append({"role": "user", "content": req_body.query})

    finally:
        db.close()

    # Call RAG logic to get LLM response stream and sources
    stream, sources = await RAGService.chat_with_documents(
        user_id=current_user.id,
        query=req_body.query,
        history=formatted_history,
        document_id=req_body.document_id,
        provider=req_body.provider,
        model=req_body.model,
    )

    async def sse_generator():
        gen_db = SessionLocal()
        full_response_text = ""
        try:
            # 1. Yield sources list immediately
            yield f"data: {json.dumps({'sources': sources})}\n\n"
            await asyncio.sleep(0.01)

            # 2. Yield streaming tokens
            async for token in stream:
                full_response_text += token
                yield f"data: {json.dumps({'token': token})}\n\n"
                await asyncio.sleep(0.005)

            # 3. Save Assistant response
            if full_response_text:
                assistant_msg = Message(
                    chat_id=chat_id, role="assistant", content=full_response_text
                )
                gen_db.add(assistant_msg)
                gen_db.commit()

            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
        finally:
            gen_db.close()

    return StreamingResponse(sse_generator(), media_type="text/event-stream")


def uuid_filename(filename: str) -> str:
    """Generate a filename with uuid prefix to prevent collision."""
    import uuid

    base, ext = os.path.splitext(filename)
    return f"{uuid.uuid4().hex}{ext}"
