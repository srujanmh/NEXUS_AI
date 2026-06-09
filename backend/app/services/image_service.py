import os
import base64
import asyncio
import httpx
import json
import urllib.parse
from app.core.config import settings


class ImageService:
    @staticmethod
    async def generate_image(prompt: str) -> str:
        """
        Generate an image from a prompt.
        Uses Gemini 2.5 Flash Image model via generateContent API with responseModalities.
        Falls back to Pollinations.ai (sana model) if Gemini fails.
        Returns a markdown image tag with base64 data URI.
        """
        prompt_clean = prompt.strip()

        # 1. Try Gemini native image generation (generateContent with IMAGE modality)
        api_key = settings.GEMINI_API_KEY
        if api_key:
            # Ordered by preference: newest/fastest image-capable models first
            image_models = [
                "gemini-2.5-flash-image",
                "gemini-3.1-flash-image",
                "gemini-3-pro-image",
            ]

            for model_name in image_models:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={api_key}"
                )
                payload = {
                    "contents": [
                        {"parts": [{"text": f"Generate an image of: {prompt_clean}"}]}
                    ],
                    "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
                }
                try:
                    async with httpx.AsyncClient(timeout=90.0) as client:
                        response = await client.post(
                            url,
                            headers={"Content-Type": "application/json"},
                            json=payload,
                        )

                        if response.status_code == 200:
                            data = response.json()
                            candidates = data.get("candidates", [])
                            if candidates:
                                parts = (
                                    candidates[0].get("content", {}).get("parts", [])
                                )
                                for part in parts:
                                    if "inlineData" in part:
                                        mime = part["inlineData"].get(
                                            "mimeType", "image/png"
                                        )
                                        b64_data = part["inlineData"].get("data", "")
                                        if b64_data:
                                            return f"![{prompt_clean}](data:{mime};base64,{b64_data})"

                        elif response.status_code == 429:
                            # Rate limited — try next model or wait briefly
                            await asyncio.sleep(2)
                            continue
                        else:
                            # Other error (400, 404, etc.) — try next model
                            continue

                except Exception:
                    continue

        # 2. Fallback: Pollinations.ai with sana model (free tier)
        #    Download the image server-side and embed as base64 data URI
        encoded_prompt = urllib.parse.quote(prompt_clean)
        pollinations_url = (
            f"https://image.pollinations.ai/prompt/{encoded_prompt}"
            f"?model=sana&nologo=true"
        )

        max_retries = 3
        for attempt in range(max_retries):
            try:
                async with httpx.AsyncClient(
                    timeout=90.0,
                    follow_redirects=True,
                    headers={
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) NexusAI/1.0"
                    },
                ) as client:
                    response = await client.get(pollinations_url)
                    if response.status_code == 200:
                        content_type = response.headers.get(
                            "content-type", "image/jpeg"
                        )
                        if "png" in content_type:
                            mime = "image/png"
                        elif "webp" in content_type:
                            mime = "image/webp"
                        else:
                            mime = "image/jpeg"

                        b64_data = base64.b64encode(response.content).decode("utf-8")
                        return f"![{prompt_clean}](data:{mime};base64,{b64_data})"

                    elif response.status_code == 402:
                        # Rate limited — wait and retry with backoff
                        wait_time = 5 * (attempt + 1)
                        await asyncio.sleep(wait_time)
                        continue
                    else:
                        await asyncio.sleep(2)
                        continue

            except Exception:
                await asyncio.sleep(2)
                continue

        # 3. If all providers failed, return an error message instead of a broken image
        return (
            f"⚠️ **Image generation temporarily unavailable.**\n\n"
            f"Both Gemini and Pollinations.ai are currently rate-limited. "
            f"Please wait a minute and try again.\n\n"
            f'Prompt: *"{prompt_clean}"*'
        )
