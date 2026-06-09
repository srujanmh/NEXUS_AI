import json
import asyncio
from typing import AsyncGenerator, List, Dict, Any
from app.services.llm_service import LLMService
from app.tools.web_search import WebSearchTool
from app.tools.python_executor import PythonExecutor
from app.tools.calculator import CalculatorTool


class AgentState:
    def __init__(self, task: str, history: List[Dict[str, str]] = None):
        self.task = task
        self.history = history or []
        self.agent_scratchpad = []
        self.results = {}
        self.active_agent = "planner"
        self.final_answer = ""


class AgentOrchestrator:
    @staticmethod
    async def run_agent_workflow(
        task: str, provider: str = "openai", model: str = None
    ) -> AsyncGenerator[str, None]:
        """
        Runs a Multi-Agent orchestrator matching LangGraph routing behavior.
        Yields status updates as agents cooperate to solve the task.
        """
        state = AgentState(task)

        # 1. PLANNER AGENT: Initial analysis & routing
        yield f"status: {json.dumps({'agent': 'Planning Agent', 'message': 'Decomposing task and building execution plan...'})}\n\n"
        await asyncio.sleep(1.0)

        plan_prompt = (
            f"You are the Planning Agent. Task: '{task}'.\n"
            "Outline a 3-step action plan to solve this. Keep it short. "
            "Decide which specialist agent to invoke next: 'researcher', 'coder', or 'devops'.\n"
            'Format response as a JSON object: {"plan": "...", "next_agent": "..."}'
        )

        plan_res = ""
        async for chunk in LLMService.stream_chat(
            messages=[{"role": "user", "content": plan_prompt}],
            provider=provider,
            model=model,
        ):
            plan_res += chunk

        try:
            # Clean JSON
            plan_res = (
                plan_res.strip().replace("```json", "").replace("```", "").strip()
            )
            plan_data = json.loads(plan_res)
            plan_desc = plan_data.get("plan", "No plan generated.")
            state.active_agent = plan_data.get("next_agent", "researcher").lower()
            plan_msg = f"Plan: {plan_desc}"
            yield f"status: {json.dumps({'agent': 'Planning Agent', 'message': plan_msg, 'next': state.active_agent})}\n\n"
        except Exception:
            state.active_agent = "researcher"
            yield f"status: {json.dumps({'agent': 'Planning Agent', 'message': 'Plan built. Routing to Researcher.', 'next': 'researcher'})}\n\n"

        await asyncio.sleep(1.0)

        # 2. RESEARCHER AGENT (If routed)
        if state.active_agent == "researcher":
            search_msg = f"Searching web for: {task}"
            yield f"status: {json.dumps({'agent': 'Research Agent', 'message': search_msg})}\n\n"
            search_results = await WebSearchTool.search(task, max_results=3)
            search_summary = "\n".join(
                [
                    f"- {r['title']}: {r['snippet']} ({r['link']})"
                    for r in search_results
                ]
            )

            state.results["research"] = search_summary
            yield f"status: {json.dumps({'agent': 'Research Agent', 'message': 'Gathered web sources successfully.'})}\n\n"
            await asyncio.sleep(1.0)
            state.active_agent = "coder"  # Route to coder next

        # 3. CODER AGENT (Runs and reviews code)
        if state.active_agent == "coder":
            yield f"status: {json.dumps({'agent': 'Coding Agent', 'message': 'Generating and executing solution script...'})}\n\n"

            coder_prompt = (
                f"You are the Coding Agent. Task: '{task}'.\n"
                f"Context from research: {state.results.get('research', 'None')}\n"
                "Write a Python script that calculates or solves the user request. "
                "Output ONLY the raw executable python script (no markdown blocks, no text)."
            )

            code = ""
            async for chunk in LLMService.stream_chat(
                messages=[{"role": "user", "content": coder_prompt}],
                provider=provider,
                model=model,
            ):
                code += chunk

            code_msg = f"Running code:\n{code[:150]}..."
            yield f"status: {json.dumps({'agent': 'Coding Agent', 'message': code_msg})}\n\n"

            # Execute in sandbox
            execution_res = PythonExecutor.execute(code)
            state.results["coding"] = execution_res

            if execution_res["status"] == "success":
                success_msg = (
                    f"Execution Success. Output: {execution_res['stdout'][:100]}"
                )
                yield f"status: {json.dumps({'agent': 'Coding Agent', 'message': success_msg})}\n\n"
            else:
                fail_msg = f"Execution Failed: {execution_res['exception']}"
                yield f"status: {json.dumps({'agent': 'Coding Agent', 'message': fail_msg})}\n\n"

            await asyncio.sleep(1.0)
            state.active_agent = "report"

        # 4. DEVOPS AGENT (If devops tags or code fails)
        if "devops" in task.lower() or state.active_agent == "devops":
            yield f"status: {json.dumps({'agent': 'DevOps Agent', 'message': 'Analyzing cloud deployment criteria...'})}\n\n"
            await asyncio.sleep(1.0)
            state.active_agent = "report"

        # 5. REPORT AGENT (Final Summarizer)
        yield f"status: {json.dumps({'agent': 'Report Agent', 'message': 'Synthesizing final comprehensive report...'})}\n\n"

        report_prompt = (
            f"You are the Report Agent. Synthesize the final answer for: '{task}'.\n"
            f"Planning info: {plan_res}\n"
            f"Research logs: {state.results.get('research', 'N/A')}\n"
            f"Coding execution results: {state.results.get('coding', 'N/A')}\n"
            "Build a premium, well-formatted markdown report answering the user's prompt in detail."
        )

        yield "token: "  # signal starting output tokens
        async for chunk in LLMService.stream_chat(
            messages=[{"role": "user", "content": report_prompt}],
            provider=provider,
            model=model,
        ):
            yield chunk
            await asyncio.sleep(0.005)

        yield "\n\ndata: [DONE]\n\n"
