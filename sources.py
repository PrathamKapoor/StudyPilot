"""Explicit, bounded source searches. Never fetch arbitrary URLs or attach learner records."""
import html
from privacy import assert_shareable
import json
import os
import re
import urllib.parse
import urllib.request
from guide import NoRedirect, Unavailable

WIKI = "https://en.wikipedia.org/w/api.php"
BRAVE = "https://api.search.brave.com/res/v1/web/search"

def clean(value, limit):
    if not isinstance(value, str):
        return ""
    return " ".join(html.unescape(re.sub(r"<[^>]*>", "", value)).split())[:limit]

def safe_url(value):
    if not isinstance(value,str) or len(value)>2000 or any(ord(x)<32 for x in value):
        return ""
    try:
        parsed=urllib.parse.urlsplit(value)
        if parsed.scheme!="https" or not parsed.hostname or parsed.username or parsed.password:
            return ""
        return value
    except ValueError:
        return ""

def acquire(data):
    if (not isinstance(data,dict) or set(data)!={"query","confirm","provider"}
            or data["confirm"] is not True or data["provider"] not in ("wiki","web")
            or not isinstance(data["query"],str) or not 1<=len(data["query"].strip())<=300
            or any(ord(c)<32 for c in data["query"])):
        raise ValueError()
    query=data["query"].strip()
    assert_shareable(query)
    web=data["provider"]=="web"
    headers={"User-Agent":"StudyPilot/1.0 (student research prototype)","Accept":"application/json"}
    if web:
        key=os.environ.get("BRAVE_SEARCH_API_KEY")
        if not key:
            raise Unavailable("Full-web API search is not configured. Choose Wikipedia, or open the web search in your browser.")
        endpoint=BRAVE
        headers["X-Subscription-Token"]=key
        params={"q":query,"count":5,"safesearch":"moderate"}
    else:
        endpoint=WIKI
        params={"action":"query","list":"search","srsearch":query,"srlimit":5,"srnamespace":0,"format":"json"}
    req=urllib.request.Request(endpoint+"?"+urllib.parse.urlencode(params),headers=headers)
    try:
        with urllib.request.build_opener(NoRedirect()).open(req,timeout=12) as reply:
            raw=reply.read(524289)
            if len(raw)>524288:raise ValueError()
            payload=json.loads(raw)
        items=payload.get("web",{}).get("results",[]) if web else payload.get("query",{}).get("search",[])
        if not isinstance(items,list) or "error" in payload:raise ValueError()
        results=[]
        for row in items[:5]:
            if not isinstance(row,dict):continue
            title=clean(row.get("title"),200)
            snippet=clean(row.get("description" if web else "snippet"),350)
            url=safe_url(row.get("url")) if web else ("https://en.wikipedia.org/?curid="+str(row["pageid"]) if type(row.get("pageid")) is int and row["pageid"]>0 else "")
            if url and title:results.append(dict(title=title,snippet=snippet,url=url))
        return dict(provider="Brave web search" if web else "Wikipedia",results=results)
    except (OSError,ValueError,TypeError,AttributeError,KeyError) as exc:
        raise Unavailable("Search is unavailable right now. Open the browser search instead.") from exc
