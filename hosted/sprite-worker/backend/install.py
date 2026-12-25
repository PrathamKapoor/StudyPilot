"""Provision just the three V3 defaults on a Linux x86-64 Sprite."""
import concurrent.futures, os, pathlib, platform, shutil, subprocess, tarfile, tempfile
from runtime import HOME, MODELS, BIN, check

RELEASE='b13681'
ARCHIVE='https://github.com/ggml-org/llama.cpp/releases/download/b13681/llama-b13681-bin-ubuntu-x64.tar.gz'
SHA='1d016eb3f2836426cbc9460136f80ae291d3780bd240757db7f193b89773ed47'
def fetch(url,file,sha):
    if not file.exists():
        part=file.with_suffix(file.suffix+'.part')
        try:
            subprocess.run(['curl','--fail','--silent','--show-error','--location','--proto','=https',
                            '--retry','2','--max-time','540','--output',str(part),url],check=True)
            check(part,sha)
            os.replace(part,file)
        finally:
            part.unlink(missing_ok=True)
    else:
        check(file,sha)
    print('Verified',file.name,flush=True)
def model(tier):
    _,repo,name,_,sha=MODELS[tier]
    fetch('https://huggingface.co/'+repo+'/resolve/main/'+name,HOME/'models'/name,sha)
def main():
    if platform.machine()!='x86_64' or platform.system()!='Linux':
        raise RuntimeError('The pinned CPU build requires Linux x86-64.')
    HOME.mkdir(exist_ok=True,parents=True)
    (HOME/'models').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=HOME) as tmp:
        archive=pathlib.Path(tmp)/'llama.tar.gz'
        fetch(ARCHIVE,archive,SHA)
        with tarfile.open(archive) as bundle:
            bundle.extractall(tmp,filter='data')
        root=next(pathlib.Path(tmp).glob('*/llama-server')).parent
        BIN.parent.mkdir(exist_ok=True)
        for f in root.iterdir():
            if f.is_file() and (f.name=='llama-server' or '.so' in f.name):
                shutil.copyfile(f,BIN.parent/f.name)
        BIN.chmod(0o755)
        subprocess.run([str(BIN),'--version'],check=True,env={**os.environ,'LD_LIBRARY_PATH':str(BIN.parent)})
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        list(pool.map(model,MODELS))
if __name__=='__main__':
    main()
