import os
import json
import httpx
import uuid
from typing import List, Dict, Any
from app.core.config import settings

# Attempt to import chromadb, fallback if not available
try:
    import chromadb
    CHROMA_AVAILABLE = True
except ImportError:
    CHROMA_AVAILABLE = False

class MockChromaCollection:
    """Mock ChromaDB collection for environment fallback."""
    def __init__(self, name: str):
        self.name = name
        self.data = {}

    def add(self, ids: List[str], documents: List[str], embeddings: List[List[float]], metadatas: List[Dict]):
        for idx, doc_id in enumerate(ids):
            self.data[doc_id] = {
                "document": documents[idx],
                "embedding": embeddings[idx],
                "metadata": metadatas[idx] if metadatas else {}
            }

    def query(self, query_embeddings: List[List[float]], n_results: int = 5) -> Dict:
        # Return all documents as simple similarity mock (returns all in reverse insert order)
        docs = []
        ids = []
        metadatas = []
        for doc_id, val in list(self.data.items())[-n_results:]:
            docs.append(val["document"])
            ids.append(doc_id)
            metadatas.append(val["metadata"])
        
        return {
            "documents": [docs],
            "ids": [ids],
            "metadatas": [metadatas],
            "distances": [[0.1] * len(docs)]
        }

    def delete(self, ids: List[str]):
        for doc_id in ids:
            if doc_id in self.data:
                del self.data[doc_id]

class MockChromaClient:
    """Mock ChromaDB Client."""
    def __init__(self):
        self.collections = {}

    def get_or_create_collection(self, name: str, embedding_function: Any = None):
        if name not in self.collections:
            self.collections[name] = MockChromaCollection(name)
        return self.collections[name]

# Global Chroma Client Instance
if CHROMA_AVAILABLE:
    try:
        # Use persistent local client
        chroma_client = chromadb.PersistentClient(path=settings.CHROMA_DB_PATH)
    except Exception:
        chroma_client = MockChromaClient()
else:
    chroma_client = MockChromaClient()


class MemoryService:
    @staticmethod
    async def get_embedding(text: str) -> List[float]:
        """Generate vector embedding for a piece of text (default 1536 dim)."""
        # 1. Try OpenAI if API Key present
        if settings.OPENAI_API_KEY:
            url = "https://api.openai.com/v1/embeddings"
            headers = {
                "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                "Content-Type": "application/json"
            }
            payload = {
                "model": "text-embedding-3-small",
                "input": text
            }
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(url, headers=headers, json=payload)
                    if resp.status_code == 200:
                        return resp.json()["data"][0]["embedding"]
            except Exception:
                pass

        # 2. Try Gemini if API Key present
        if settings.GEMINI_API_KEY:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={settings.GEMINI_API_KEY}"
            payload = {
                "model": "models/text-embedding-004",
                "content": {
                    "parts": [{"text": text}]
                }
            }
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    resp = await client.post(url, json=payload)
                    if resp.status_code == 200:
                        return resp.json()["embedding"]["values"]
            except Exception:
                pass

        # 3. Fallback: Return a simple deterministic vector (dimension 1536) for development
        # This prevents crashes when no keys are available
        vector = [0.0] * 1536
        for idx, char in enumerate(text[:1536]):
            vector[idx % 1536] = float(ord(char)) / 255.0
        return vector

    @staticmethod
    async def add_memory(user_id: str, fact_text: str) -> str:
        """Add a new semantic fact to ChromaDB and return the vector_id."""
        vector_id = str(uuid.uuid4())
        embedding = await MemoryService.get_embedding(fact_text)
        
        collection = chroma_client.get_or_create_collection(
            name=f"nexus_memory_{user_id.replace('-', '_')}"
        )
        
        collection.add(
            ids=[vector_id],
            documents=[fact_text],
            embeddings=[embedding],
            metadatas=[{"user_id": user_id}]
        )
        return vector_id

    @staticmethod
    async def get_relevant_memories(user_id: str, query: str, limit: int = 5) -> List[Dict[str, Any]]:
        """Query ChromaDB for relevant facts matching user input."""
        collection = chroma_client.get_or_create_collection(
            name=f"nexus_memory_{user_id.replace('-', '_')}"
        )
        
        embedding = await MemoryService.get_embedding(query)
        results = collection.query(
            query_embeddings=[embedding],
            n_results=limit
        )

        memories = []
        if results and "documents" in results and results["documents"]:
            docs = results["documents"][0]
            ids = results["ids"][0]
            for idx, doc in enumerate(docs):
                memories.append({
                    "vector_id": ids[idx],
                    "fact": doc
                })
        return memories

    @staticmethod
    async def delete_memory(user_id: str, vector_id: str):
        """Remove a fact from ChromaDB."""
        collection = chroma_client.get_or_create_collection(
            name=f"nexus_memory_{user_id.replace('-', '_')}"
        )
        collection.delete(ids=[vector_id])

    @staticmethod
    async def extract_memories_from_chat(chat_id: str, user_id: str, db: Any):
        """
        Scan recent messages in a chat and extract key user facts
        (preferences, names, jobs, tasks) to update long-term memory.
        """
        # Fetch last 6 messages
        from app.models.message import Message
        from app.models.memory import Memory
        from app.services.llm_service import LLMService

        messages = db.query(Message).filter(Message.chat_id == chat_id).order_by(Message.created_at.desc()).limit(6).all()
        messages.reverse()

        if len(messages) < 2:
            return

        # Prepare payload for LLM analysis
        chat_text = "\n".join([f"{m.role}: {m.content}" for m in messages])
        
        prompt = (
            "Analyze the following conversation segment between a User and an Assistant. "
            "Extract any long-term personal facts, user preferences, names, background, or learning goals about the User. "
            "Rules:\n"
            "1. Output ONLY a JSON list of plain text facts (e.g. [\"User's name is John\", \"User prefers Python over Java\"]).\n"
            "2. If no new long-term facts are declared, output an empty list: [].\n"
            "3. Do not include temporary questions, conversation filler, or greeting statements.\n"
            f"Conversation:\n{chat_text}\n"
            "JSON Output:"
        )

        response_str = ""
        # Use available credentials or default to Gemini/OpenAI
        provider = "openai" if settings.OPENAI_API_KEY else "gemini" if settings.GEMINI_API_KEY else "ollama"
        
        try:
            async for chunk in LLMService.stream_chat(
                messages=[{"role": "user", "content": prompt}],
                provider=provider
            ):
                response_str += chunk
            
            # Clean and parse JSON list
            response_str = response_str.strip()
            # Handle markdown codeblock surrounding JSON
            if response_str.startswith("```json"):
                response_str = response_str[7:]
            if response_str.endswith("```"):
                response_str = response_str[:-3]
            response_str = response_str.strip()
            
            facts = json.loads(response_str)
            if isinstance(facts, list):
                for fact in facts:
                    # Save fact to DB and Vector DB
                    vector_id = await MemoryService.add_memory(user_id, fact)
                    db_mem = Memory(user_id=user_id, fact_text=fact, vector_id=vector_id)
                    db.add(db_mem)
                db.commit()
        except Exception:
            # Silence failures in background memory extraction to prevent chat disruption
            pass
