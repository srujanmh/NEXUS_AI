import os
import zipfile
import xml.etree.ElementTree as ET
from typing import List, Dict, Any
import uuid

from app.core.config import settings
from app.services.memory_service import MemoryService, chroma_client

# Attempt to load PyPDF for PDF parsing, fallback if not available
try:
    import pypdf
    PYPDF_AVAILABLE = True
except ImportError:
    PYPDF_AVAILABLE = False

class RAGService:
    @staticmethod
    def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> List[str]:
        """Split text into overlapping chunks recursively or by character offsets."""
        chunks = []
        if not text:
            return chunks
        
        start = 0
        while start < len(text):
            end = min(start + chunk_size, len(text))
            chunks.append(text[start:end])
            start += chunk_size - overlap
            
        return chunks

    @staticmethod
    def extract_text_from_pdf(file_path: str) -> str:
        """Extract text content from PDF file."""
        text = ""
        if PYPDF_AVAILABLE:
            try:
                with open(file_path, "rb") as f:
                    reader = pypdf.PdfReader(f)
                    for page in reader.pages:
                        extracted = page.extract_text()
                        if extracted:
                            text += extracted + "\n"
                return text
            except Exception as e:
                # PDF parsing failed, return whatever we can or raise
                pass
        
        # Simple fallback: extract strings from binary if no library, but let's just log
        return f"[PDF parsing fallback - install pypdf to read {os.path.basename(file_path)}]"

    @staticmethod
    def extract_text_from_docx(file_path: str) -> str:
        """Extract plain text from a DOCX file without python-docx using zipfile."""
        try:
            # A docx is a zip file containing word/document.xml
            with zipfile.ZipFile(file_path) as docx:
                xml_content = docx.read('word/document.xml')
                root = ET.fromstring(xml_content)
                
                # Namespace for Word processingML
                ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
                
                # Extract text elements
                paragraphs = []
                for p in root.findall('.//w:p', ns):
                    texts = [t.text for t in p.findall('.//w:t', ns) if t.text]
                    if texts:
                        paragraphs.append(''.join(texts))
                return '\n'.join(paragraphs)
        except Exception:
            return f"[DOCX parsing failed for {os.path.basename(file_path)}]"

    @staticmethod
    def extract_text(file_path: str, file_type: str) -> str:
        """Helper to extract text based on file type."""
        file_type = file_type.lower()
        if file_type == "pdf":
            return RAGService.extract_text_from_pdf(file_path)
        elif file_type in ["docx", "doc"]:
            return RAGService.extract_text_from_docx(file_path)
        else: # txt, md, markdown
            try:
                with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                    return f.read()
            except Exception as e:
                return f"[Failed to read text file: {str(e)}]"

    @staticmethod
    async def process_and_index_document(
        user_id: str, 
        doc_id: str, 
        file_path: str, 
        filename: str,
        file_type: str
    ) -> int:
        """
        Extract text, chunk it, generate embeddings, and store them in ChromaDB.
        Returns the number of indexed chunks.
        """
        # 1. Extract text
        text = RAGService.extract_text(file_path, file_type)
        if not text.strip():
            return 0
        
        # 2. Chunk text
        chunks = RAGService.chunk_text(text)
        if not chunks:
            return 0

        # 3. Connect to Chroma RAG Collection
        collection = chroma_client.get_or_create_collection(
            name=f"nexus_rag_{user_id.replace('-', '_')}"
        )

        # 4. Generate embeddings and upload in batches
        ids = []
        documents = []
        embeddings = []
        metadatas = []

        for idx, chunk in enumerate(chunks):
            chunk_id = f"{doc_id}_{idx}"
            chunk_emb = await MemoryService.get_embedding(chunk)
            
            ids.append(chunk_id)
            documents.append(chunk)
            embeddings.append(chunk_emb)
            metadatas.append({
                "document_id": doc_id,
                "filename": filename,
                "chunk_index": idx
            })

        # Add to vector store
        collection.add(
            ids=ids,
            documents=documents,
            embeddings=embeddings,
            metadatas=metadatas
        )

        return len(chunks)

    @staticmethod
    async def query_documents(
        user_id: str, 
        query: str, 
        document_id: str = None, 
        limit: int = 5
    ) -> List[Dict[str, Any]]:
        """Query ChromaDB for chunks matching user query, optionally filtered by document_id."""
        collection = chroma_client.get_or_create_collection(
            name=f"nexus_rag_{user_id.replace('-', '_')}"
        )

        query_emb = await MemoryService.get_embedding(query)
        
        # Apply filter if document_id is provided
        where_filter = None
        if document_id:
            where_filter = {"document_id": document_id}

        results = collection.query(
            query_embeddings=[query_emb],
            n_results=limit,
            where=where_filter
        )

        nodes = []
        if results and "documents" in results and results["documents"]:
            docs = results["documents"][0]
            metas = results["metadatas"][0]
            ids = results["ids"][0]
            for idx, doc in enumerate(docs):
                nodes.append({
                    "chunk_id": ids[idx],
                    "content": doc,
                    "document_id": metas[idx]["document_id"],
                    "filename": metas[idx]["filename"]
                })
        return nodes

    @staticmethod
    async def delete_document_index(user_id: str, doc_id: str):
        """Remove all document chunks from ChromaDB."""
        collection = chroma_client.get_or_create_collection(
            name=f"nexus_rag_{user_id.replace('-', '_')}"
        )
        # We delete by querying or deleting specific list of IDs.
        # Since Chroma doesn't support direct wildcard delete in all versions, we delete using metadata filter
        # Or we query for the IDs and delete them.
        try:
            # Query IDs belonging to this document
            results = collection.query(
                query_embeddings=[[0.0]*1536], # mock vector search
                n_results=10000,
                where={"document_id": doc_id}
            )
            if results and "ids" in results and results["ids"][0]:
                collection.delete(ids=results["ids"][0])
        except Exception:
            pass

    @staticmethod
    async def chat_with_documents(
        user_id: str,
        query: str,
        history: List[Dict[str, str]],
        document_id: str = None,
        provider: str = "openai",
        model: str = None
    ):
        """
        1. Retrieve matching chunks from vector database.
        2. Inject chunks as context in a system instruction.
        3. Trigger LLM streaming.
        4. Return tuple (stream, sources).
        """
        # Retrieve relevant chunks
        sources = await RAGService.query_documents(
            user_id=user_id,
            query=query,
            document_id=document_id,
            limit=5
        )

        # Build context prompt
        context_str = ""
        for idx, src in enumerate(sources):
            context_str += f"[{idx+1}] File: {src['filename']}\nContent: {src['content']}\n\n"

        system_instruction = (
            "You are a helpful assistant utilizing document context to answer questions.\n"
            "Use the provided context sections below to answer the user's question. "
            "If you do not know the answer or the context doesn't support it, state that you cannot find it in the documents.\n"
            "Always cite your sources by referencing the file names and citation index [1], [2], etc., matching the context numbers.\n\n"
            f"--- DOCUMENT CONTEXT ---\n{context_str}\n"
        )

        # Setup messages payload. Prepend system context to history
        messages = [{"role": "system", "content": system_instruction}] + history
        
        # Get stream
        stream = LLMService.stream_chat(
            messages=messages,
            provider=provider,
            model=model
        )
        
        return stream, sources
