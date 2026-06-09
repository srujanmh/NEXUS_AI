import json
import httpx
from typing import AsyncGenerator, List, Dict
from app.core.config import settings


class LLMService:
    @staticmethod
    async def stream_chat(
        messages: List[Dict[str, str]], provider: str = "openai", model: str = None
    ) -> AsyncGenerator[str, None]:
        """
        Generate asynchronous stream of tokens from LLM providers.
        Supports OpenAI, Gemini, Claude (Anthropic), and Ollama.
        """
        provider = provider.lower()

        # Sandbox fallback check for missing API keys
        is_missing_key = (
            (provider == "openai" and not settings.OPENAI_API_KEY)
            or (provider == "gemini" and not settings.GEMINI_API_KEY)
            or (provider == "claude" and not settings.ANTHROPIC_API_KEY)
        )

        if is_missing_key:
            yield (
                f"⚠️ **NEXUS AI Sandbox Mode** ⚠️\n\n"
                f"The API key for **{provider.upper()}** is not configured in your environment.\n\n"
                "**How to configure credentials:**\n"
                "1. Open the project folder on your system.\n"
                "2. Open `docker-compose.yml` or create a `.env` file.\n"
                "3. Set the variables: `OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` with your active API tokens.\n"
                "4. Restart the containers: `docker-compose down && docker-compose up --build`.\n\n"
                "Alternatively, if you run models locally, go to the **LLM Settings** tab and select **Ollama**.\n\n"
                "Here is a mock response demonstrating the streaming interface:\n\n"
                '*"Hello! I am your local Nexus assistant running in Sandbox mode. Please configure your model API credentials to unlock active responses!"*'
            )
            return

        if provider == "openai":
            api_key = settings.OPENAI_API_KEY

            selected_model = model or "gpt-4o-mini"
            url = "https://api.openai.com/v1/chat/completions"
            headers = {
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            }
            # Convert system/user messages to standard format
            payload = {"model": selected_model, "messages": messages, "stream": True}

            async with httpx.AsyncClient(timeout=60.0) as client:
                try:
                    async with client.stream(
                        "POST", url, headers=headers, json=payload
                    ) as response:
                        if response.status_code != 200:
                            err_content = await response.aread()
                            yield f"Error from OpenAI: {response.status_code} - {err_content.decode()}"
                            return

                        async for line in response.aiter_lines():
                            if line.startswith("data: "):
                                data_str = line[6:].strip()
                                if data_str == "[DONE]":
                                    break
                                try:
                                    data_json = json.loads(data_str)
                                    choice = data_json.get("choices", [{}])[0]
                                    delta = choice.get("delta", {})
                                    content = delta.get("content", "")
                                    if content:
                                        yield content
                                except Exception:
                                    continue
                except Exception as e:
                    yield f"Connection Error: {str(e)}"

        elif provider == "gemini":
            api_key = settings.GEMINI_API_KEY
            if not api_key:
                yield "Error: Gemini API Key not configured."
                return

            selected_model = model or "gemini-1.5-flash"

            # Fallback models to try in order
            models_to_try = [selected_model]
            # Try to add modern models first if they are not the selected model
            newer_fallbacks = [
                "gemini-2.5-flash",
                "gemini-2.0-flash",
                "gemini-flash-latest",
                "gemini-pro-latest",
            ]
            for mf in newer_fallbacks:
                if mf not in models_to_try:
                    models_to_try.append(mf)

            # Legacy fallbacks
            legacy_fallbacks = [
                "gemini-1.5-flash",
                "gemini-1.5-flash-latest",
                "gemini-1.5-pro",
                "gemini-pro",
                "gemini-1.0-pro",
            ]
            for mf in legacy_fallbacks:
                if mf not in models_to_try:
                    models_to_try.append(mf)

            # Translate messages to Gemini structure (role: user/model, parts: text)
            contents = []
            for msg in messages:
                role = "user" if msg["role"] in ["user", "system"] else "model"
                contents.append({"role": role, "parts": [{"text": msg["content"]}]})

            payload = {"contents": contents}
            headers = {"Content-Type": "application/json"}

            success = False
            last_error = ""
            for current_model in models_to_try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{current_model}:streamGenerateContent?key={api_key}"
                try:
                    async with httpx.AsyncClient(timeout=60.0) as client:
                        async with client.stream(
                            "POST", url, headers=headers, json=payload
                        ) as response:
                            if response.status_code == 200:
                                success = True
                                buffer = ""
                                async for chunk in response.aiter_text():
                                    buffer += chunk
                                    while True:
                                        text_marker = '"text": "'
                                        start_idx = buffer.find(text_marker)
                                        if start_idx == -1:
                                            text_marker = '"text":"'
                                            start_idx = buffer.find(text_marker)

                                        if start_idx == -1:
                                            break

                                        search_start = start_idx + len(text_marker)
                                        end_idx = -1
                                        i = search_start
                                        while i < len(buffer):
                                            if (
                                                buffer[i] == '"'
                                                and buffer[i - 1] != "\\"
                                            ):
                                                end_idx = i
                                                break
                                            i += 1

                                        if end_idx == -1:
                                            break

                                        escaped_val = buffer[search_start:end_idx]
                                        try:
                                            decoded = json.loads(f'"{escaped_val}"')
                                            yield decoded
                                        except Exception:
                                            yield escaped_val

                                        buffer = buffer[end_idx + 1 :]
                                return
                            else:
                                err_content = await response.aread()
                                err_str = err_content.decode()
                                last_error = f"Model {current_model} returned status code {response.status_code}: {err_str}"
                                is_fallback_error = (
                                    response.status_code == 404
                                    or response.status_code == 429
                                    or "not found" in err_str.lower()
                                    or "quota" in err_str.lower()
                                    or "resource_exhausted" in err_str.lower()
                                    or "limit" in err_str.lower()
                                )
                                if is_fallback_error:
                                    continue
                                else:
                                    yield f"Error from Gemini: {response.status_code} - {err_str}"
                                    return
                except Exception as e:
                    last_error = f"Model {current_model} connection exception: {str(e)}"
                    if current_model == models_to_try[-1]:
                        yield f"Connection Error: {str(e)}"
                        return

            if not success:
                error_msg = f"Error: All Gemini models tried ({', '.join(models_to_try)}) failed, returned 404, or hit quota limits (429)."
                if last_error:
                    error_msg += f"\n\nLast encountered error details:\n{last_error}"
                yield error_msg

        elif provider == "claude":
            api_key = settings.ANTHROPIC_API_KEY
            if not api_key:
                yield "Error: Anthropic API Key not configured."
                return

            selected_model = model or "claude-3-5-sonnet-20241022"
            url = "https://api.anthropic.com/v1/messages"
            headers = {
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            }

            # Claude expects messages to not start with system. We can separate system if any.
            system_msg = ""
            chat_messages = []
            for msg in messages:
                if msg["role"] == "system":
                    system_msg = msg["content"]
                else:
                    chat_messages.append(
                        {"role": msg["role"], "content": msg["content"]}
                    )

            payload = {
                "model": selected_model,
                "messages": chat_messages,
                "max_tokens": 4096,
                "stream": True,
            }
            if system_msg:
                payload["system"] = system_msg

            async with httpx.AsyncClient(timeout=60.0) as client:
                try:
                    async with client.stream(
                        "POST", url, headers=headers, json=payload
                    ) as response:
                        if response.status_code != 200:
                            err_content = await response.aread()
                            yield f"Error from Claude: {response.status_code} - {err_content.decode()}"
                            return

                        async for line in response.aiter_lines():
                            line = line.strip()
                            if line.startswith("data:"):
                                data_str = line[5:].strip()
                                try:
                                    data_json = json.loads(data_str)
                                    event_type = data_json.get("type")
                                    if event_type == "content_block_delta":
                                        text = data_json.get("delta", {}).get(
                                            "text", ""
                                        )
                                        if text:
                                            yield text
                                except Exception:
                                    continue
                except Exception as e:
                    yield f"Connection Error: {str(e)}"

        elif provider == "ollama":
            selected_model = model or "llama3"
            url = f"{settings.OLLAMA_BASE_URL}/api/chat"
            payload = {"model": selected_model, "messages": messages, "stream": True}

            async with httpx.AsyncClient(timeout=60.0) as client:
                try:
                    async with client.stream("POST", url, json=payload) as response:
                        if response.status_code != 200:
                            yield f"Error from Ollama: {response.status_code}"
                            return

                        async for line in response.aiter_lines():
                            if line:
                                try:
                                    data_json = json.loads(line)
                                    content = data_json.get("message", {}).get(
                                        "content", ""
                                    )
                                    if content:
                                        yield content
                                except Exception:
                                    continue
                except Exception as e:
                    yield f"Ollama Connection Error: {str(e)}"
        else:
            yield f"Error: Unsupported provider '{provider}'."
