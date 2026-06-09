import httpx
import re
from typing import List, Dict, Any


class WebSearchTool:
    @staticmethod
    async def search(query: str, max_results: int = 5) -> List[Dict[str, str]]:
        """
        Search the web using DuckDuckGo HTML scraping.
        No API key required, zero-config, highly robust.
        """
        url = "https://html.duckduckgo.com/html/"
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        data = {"q": query}

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(url, headers=headers, data=data)
                if response.status_code != 200:
                    return [
                        {
                            "title": "Error",
                            "link": "",
                            "snippet": "Search request failed.",
                        }
                    ]

                html = response.text

                # Extract results using regex to avoid external dependency issues
                # Search results in DDG HTML look like:
                # <a class="result__url" href="URL">...</a>
                # <a class="result__snippet" ...>Snippet</a>
                results = []

                # Match result divs
                matches = re.findall(
                    r'<div class="result[^"]*">.*?<a class="result__snippet"[^>]*>(.*?)</a>.*?<a class="result__url" href="([^"]*)".*?>(.*?)</a>',
                    html,
                    re.DOTALL,
                )

                # If regex fails, try matching segments
                if not matches:
                    # Alternative regex match
                    titles = re.findall(
                        r'<a class="result__snippet"[^>]*>(.*?)</a>', html, re.DOTALL
                    )
                    links = re.findall(r'<a class="result__url" href="([^"]*)"', html)
                    # Simple zip
                    for idx in range(min(len(titles), len(links), max_results)):
                        clean_snippet = re.sub(r"<[^>]+>", "", titles[idx]).strip()
                        results.append(
                            {
                                "title": f"Result {idx+1}",
                                "link": links[idx],
                                "snippet": clean_snippet,
                            }
                        )
                else:
                    for match in matches[:max_results]:
                        snippet, link, title = match
                        # Clean HTML tags
                        clean_title = re.sub(r"<[^>]+>", "", title).strip()
                        clean_snippet = re.sub(r"<[^>]+>", "", snippet).strip()
                        results.append(
                            {
                                "title": clean_title,
                                "link": link,
                                "snippet": clean_snippet,
                            }
                        )

                if not results:
                    # Try a simpler match for titles and snippets
                    # Duckduckgo HTML is very stable, but if empty:
                    return [
                        {
                            "title": "No Results",
                            "link": "",
                            "snippet": f"No results found for query: {query}",
                        }
                    ]

                return results

        except Exception as e:
            return [
                {
                    "title": "Search Error",
                    "link": "",
                    "snippet": f"Failed to perform search: {str(e)}",
                }
            ]
