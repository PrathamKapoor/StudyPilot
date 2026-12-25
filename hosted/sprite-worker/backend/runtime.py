"""One GGUF resident at a time, one llama.cpp slot, CPU only. Linux, Python 3.11+."""
import asyncio, hashlib, json, os, pathlib, socket, time
import httpx
P = pathlib.Path
ROOT = P(__file__).resolve().parent
HOME = P(os.environ.get("POCKET_HOME", ROOT / "state")).resolve()
BIN = HOME / "llama" / "llama-server"
SPEC = json.loads((ROOT.parent / "v3" / "models.json").read_text())
MODELS = {t["id"]: t[v] for t, v in zip(SPEC["tiers"], SPEC["defaults"], strict=True)}
MIB = 2**20
THREADS = min(4, os.cpu_count() or 1)
MIN_MB = {"0.5b": 800, "1.7b": 2560, "4b": 5120}
CONFIG = {"context":4096, "threads":THREADS, "runtime":"llama.cpp b13681"}
class Failure(Exception):
    pass

def balloon_reserve():
    # Sprites reclaim unused guest pages via virtio. Allow the guest to grow on
    # demand but never count more than the recorded outstanding balloon pages.
    if not P('/sys/bus/virtio/drivers/virtio_balloon').exists():
        return 0
    try:
        vm=dict(line.split() for line in P('/proc/vmstat').read_text().splitlines())
        pages=max(0,int(vm['balloon_inflate'])-int(vm['balloon_deflate']))
        return pages*os.sysconf('SC_PAGE_SIZE')//MIB
    except (KeyError, ValueError, OSError):
        return 0

def available():
    mem = next(int(s.split()[1])//1024 for s in P('/proc/meminfo').read_text().splitlines() if s.startswith('MemAvailable:'))
    total=next(int(s.split()[1])//1024 for s in P('/proc/meminfo').read_text().splitlines() if s.startswith('MemTotal:'))
    mem=min(total,mem+balloon_reserve())
    for cap, used in [('memory.max','memory.current'),('memory/memory.limit_in_bytes','memory/memory.usage_in_bytes')]:
        try:
            base = P('/sys/fs/cgroup')
            left = (int((base/cap).read_text()) - int((base/used).read_text()))//MIB
            # Clean file cache is reclaimable. Count only inactive file pages.
            if cap=='memory.max':
                stats = dict(s.split() for s in (base/'memory.stat').read_text().splitlines())
                left += int(stats.get('inactive_file',0))//MIB
            mem = min(mem,left)
        except (OSError, ValueError):
            pass
    return min(mem,8192)

def check(file, sha):
    with file.open("rb") as reader:
        if hashlib.file_digest(reader,'sha256').hexdigest()!=sha:
            raise Failure("Checksum mismatch for "+file.name)

def memory(pid):
    try:
        fields = dict((line.split(':')[0], line.split()[1]) for line in P(f"/proc/{pid}/status").read_text().splitlines() if line.startswith(("VmHWM:","VmRSS:")))
        return {k:round(int(v)/1024,1) for k,v in fields.items()}
    except (OSError, ValueError):
        return {}

class AnswerFilter:
    """Handle tags split across arbitrary SSE chunks."""
    def __init__(self):
        self.pending=''
        self.hidden=False
    def feed(self,part,final=False):
        self.pending+=part
        result=''
        while self.pending:
            marker='</think>' if self.hidden else '<think>'
            pos=self.pending.find(marker)
            if pos>=0:
                if not self.hidden:
                    result+=self.pending[:pos]
                self.pending=self.pending[pos+len(marker):]
                self.hidden=not self.hidden
                continue
            cut=len(self.pending)
            if not final:
                for k in range(min(len(marker)-1,len(self.pending)),0,-1):
                    if self.pending.endswith(marker[:k]):
                        cut-=k
                        break
            if not self.hidden:
                result+=self.pending[:cut]
            self.pending=self.pending[cut:]
            break
        return result

class Engine:
    def __init__(self):
        self.proc = self.tier = self.client = None
        self.checked = set()
    async def stop(self):
        if self.client:
            await self.client.aclose()
        if self.proc and self.proc.returncode is None:
            try:
                self.proc.terminate()
                await asyncio.wait_for(self.proc.wait(),5)
            except TimeoutError:
                self.proc.kill()
                await self.proc.wait()
            except ProcessLookupError:
                pass
        self.proc = self.client = self.tier = None

    async def start(self, tier):
        if self.proc and self.proc.returncode is None and self.tier == tier:
            return False
        await self.stop()
        _,_,filename,_,sha = MODELS[tier]
        path = HOME / 'models' / filename
        if not path.is_file() or not BIN.is_file():
            raise Failure("Model installation incomplete.")
        if available()<MIN_MB[tier]+256:
            raise Failure("Insufficient free memory. Try a smaller tier.")
        st = path.stat()
        key=(tier,st.st_mtime_ns,st.st_size,st.st_ino)
        if key not in self.checked:
            await asyncio.to_thread(check,path,sha)
            self.checked.add(key)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port = sock.getsockname()[1]
        opts = [str(BIN),"-m",str(path),"--alias","pocketai","--host","127.0.0.1","--port",str(port),
                "-t",str(THREADS),"-tb",str(THREADS),"-ngl","0","-np","1","-c","4096","-b","128","-ub","128",
                "--jinja","--no-warmup","--no-webui","--no-slots","--cache-ram","0","--reasoning","off",
                "--chat-template-kwargs",'{"enable_thinking":false}',"--no-context-shift"]
        if P('/sys/bus/virtio/drivers/virtio_balloon').exists():
            opts.extend(['--load-mode','none'])
        log = HOME/"runtime.log"
        with log.open("wb") as out:
            self.proc=await asyncio.create_subprocess_exec(*opts,stdout=out,stderr=out,
                env={**os.environ,"LD_LIBRARY_PATH":str(BIN.parent),"OMP_NUM_THREADS":str(THREADS)})
        self.client = httpx.AsyncClient(base_url=f"http://127.0.0.1:{port}",timeout=60,trust_env=False)
        for _ in range(450):
            if self.proc.returncode is not None:
                break
            try:
                if (await self.client.get("/health",timeout=1)).is_success:
                    self.tier=tier
                    return True
            except httpx.HTTPError:
                pass
            await asyncio.sleep(.1)
        await self.stop()
        raise Failure("Could not start the inference engine.")

    async def generate(self,tier,messages,limit):
        start = time.perf_counter()
        cold = await self.start(tier)
        loaded = time.perf_counter()
        yield {"event":"ready","load_ms":round((loaded-start)*1000),"cold":cold}
        req = dict(model='pocketai',messages=messages,max_tokens=limit,stream=True,temperature=0,
                   stream_options={'include_usage':True},cache_prompt=False,seed=42)
        # These token IDs come from the checksum-pinned GGUF tokenizers.
        if tier in ('1.7b','4b'):
            req['logit_bias']={'124901' if tier=='1.7b' else '3':-100}
        visible=AnswerFilter()
        first = None
        usage, timings, finish = {}, {}, None
        async with self.client.stream("POST","/v1/chat/completions",json=req) as resp:
            if resp.status_code==400:
                raise Failure("The prompt is too long for this model. Please shorten it.")
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                part=line[5:].strip()
                if part=='[DONE]':
                    break
                chunk=json.loads(part)
                timings=chunk.get("timings") or timings
                usage=chunk.get("usage") or usage
                for choice in chunk.get('choices',[]):
                    finish=choice.get("finish_reason") or finish
                    content=choice.get('delta',{}).get("content")
                    content=visible.feed(content or "")
                    if content:
                        if first is None:
                            first=time.perf_counter()
                        yield {"event":"text","text":content}
        tail=visible.feed('',final=True)
        if tail:
            first=first or time.perf_counter()
            yield {"event":"text","text":tail}
        end = time.perf_counter()
        if first is None or not finish:
            raise Failure("The model returned an incomplete answer.")
        n = usage.get('completion_tokens',timings.get('predicted_n'))
        rate=timings.get('predicted_per_second')
        if not rate and n and n>1 and end>first:
            rate=(n-1)/(end-first)
        yield dict(event='done',tier=tier,finish=finish,output_tokens=n,
                   prompt_tokens=usage.get('prompt_tokens',timings.get('prompt_n')),
                   decode_tps=round(rate,2) if rate else None,ttft_ms=round(1000*(first-start)),
                   total_ms=round(1000*(end-start)),peak_mib=memory(self.proc.pid).get("VmHWM"))
