"""Public API. Run one worker, no proxy-supplied client identity is trusted."""
import asyncio, contextlib, json, sqlite3, time, secrets
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from runtime import ROOT
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from runtime import Engine, HOME, MODELS, CONFIG, Failure

ORIGIN = "https://pocketai-v3.pratham-kapo-0489.chatgpt.site"
engine=Engine()
lock=asyncio.Lock()
pending=0

@asynccontextmanager
async def lifespan(app):
    HOME.mkdir(parents=True,exist_ok=True)
    try:
        yield
    finally:
        await engine.stop()

app=FastAPI(lifespan=lifespan,docs_url=None,openapi_url=None,redoc_url=None)
app.add_middleware(CORSMiddleware,allow_origins=[ORIGIN],allow_methods=['POST','GET'],allow_headers=['content-type'])

class Chat(BaseModel):
    model_config=ConfigDict(extra='forbid',str_strip_whitespace=True,strict=True)
    tier:Literal['0.5b','1.7b','4b']
    prompt:str=Field(min_length=1,max_length=3000)
    max_tokens:int=Field(ge=1,le=192,default=128)

def admit(now):
    # Store timestamps only, survive restarts and model swaps.
    db=sqlite3.connect(HOME/'quota.sqlite')
    try:
        with db:
            db.execute('CREATE TABLE IF NOT EXISTS uses (ts integer)')
            db.execute('DELETE FROM uses WHERE ts <= ?', (now-86400,))
            count, minute=db.execute('SELECT count(*),coalesce(sum(ts>?),0) FROM uses',(now-60,)).fetchone()
            if count>=36 or minute>=6:
                raise HTTPException(429,'Shared demo limit reached. Try again later.')
            db.execute('INSERT INTO uses VALUES (?)',(now,))
    finally:
        db.close()

@app.get('/api/health')
def health():
    return dict(service="StudyPilot Inference 1.0",ready=all((HOME/'models'/m[2]).is_file() for m in MODELS.values())
                and (HOME/'llama/llama-server').is_file(),tiers=list(MODELS),**CONFIG)

def packet(data):
    return 'data: '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n\n'

async def produce(chat,queue):
    try:
        async with asyncio.timeout(105):
            async with lock:
                try:
                    await queue.put(dict(event='loading',tier=chat.tier))
                    async with asyncio.timeout(90):
                        async for e in engine.generate(chat.tier,[dict(role="user",content=chat.prompt)],chat.max_tokens):
                            await queue.put(e)
                except BaseException:
                    await engine.stop()
                    raise
    except Failure as e:
        await queue.put(dict(event='error',message=str(e)))
    except TimeoutError:
        await queue.put(dict(event='error',message="The request timed out. Try a shorter prompt or smaller model."))
    except Exception:
        await queue.put(dict(event='error',message="Inference failed. Try again with a shorter prompt."))
    finally:
        queue.put_nowait(None)

async def events(chat):
    global pending
    queue=asyncio.Queue()
    task=asyncio.create_task(produce(chat,queue))
    try:
        yield packet(dict(event='accepted',tier=chat.tier))
        while True:
            try:
                evt=await asyncio.wait_for(queue.get(),8)
            except TimeoutError:
                yield ': heartbeat\n\n'
                continue
            if evt is None:
                break
            yield packet(evt)
    finally:
        pending-=1
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await asyncio.shield(task)

@app.post('/api/chat')
async def chat(request:Request):
    global pending
    # A service-scoped token, never an organization-wide Fly key.
    try:
        wanted=(HOME/'access.token').read_text().strip()
    except OSError:
        raise HTTPException(503,'Inference is not configured.')
    supplied=request.headers.get('authorization','')
    if not wanted or not secrets.compare_digest(supplied,'Bearer '+wanted):
        raise HTTPException(401,'Inference access token required.')
    origin=request.headers.get('origin')
    host=request.headers.get('host','')
    local=host.split(':')[0] in ('127.0.0.1','localhost')
    same_origin=(local and origin=='http://'+host) or (host.endswith('.sprites.app') and origin=='https://'+host)
    if origin not in (None, ORIGIN) and not same_origin:
        raise HTTPException(403,'Origin rejected.')
    if request.headers.get('content-type','').split(';')[0].strip().lower()!='application/json':
        raise HTTPException(415,'Use application/json.')
    body=bytearray()
    async for chunk in request.stream():
        if len(chunk)+len(body)>10000:
            raise HTTPException(413,'Message too large.')
        body.extend(chunk)
    try:
        data=Chat.model_validate_json(body)
    except ValidationError:
        raise HTTPException(422,'Choose a V3 tier, a nonempty prompt and up to 192 output tokens.')
    if len(data.prompt.encode())>7500 or '\x00' in data.prompt:
        raise HTTPException(413,'Please shorten your message.')
    if pending>=2:
        raise HTTPException(429,'The model is busy. Please retry in a moment.')
    admit(int(time.time()))
    pending+=1
    return StreamingResponse(events(data),media_type='text/event-stream',
        headers={'Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'})


# The worker can serve its own UI. The separate selector uses its configured public endpoint.
WEB=ROOT.parent / 'dist'
if WEB.is_dir():
    @app.get('/deployment.json')
    def config():
        return {'endpoint':'.'}

    @app.get('/benchmark.json')
    def benchmarks():
        result=ROOT.parent/'results.json'
        return FileResponse(result if result.is_file() else WEB/'benchmark.json')

    app.mount('/',StaticFiles(directory=WEB,html=True),name='site')
