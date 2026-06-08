from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional

from app.api.v1.auth import get_current_user
from app.models.user import User
from app.agents.orchestrator import AgentOrchestrator

router = APIRouter()

class AgentRunRequest(BaseModel):
    task: str
    provider: Optional[str] = "openai"
    model: Optional[str] = None

@router.post("/run")
async def run_agents(
    req_body: AgentRunRequest,
    current_user: User = Depends(get_current_user)
) -> StreamingResponse:
    """
    Execute a task using the Multi-Agent framework.
    Streams execution status from each agent (Planner, Researcher, Coder, DevOps)
    before streaming the final comprehensive report.
    """
    if not req_body.task.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Task prompt cannot be empty."
        )

    # Return stream
    stream = AgentOrchestrator.run_agent_workflow(
        task=req_body.task,
        provider=req_body.provider,
        model=req_body.model
    )

    return StreamingResponse(stream, media_type="text/event-stream")
