import argparse, hashlib, json, os, time
from collections import Counter
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
import psutil

parser=argparse.ArgumentParser()
parser.add_argument('directory',type=Path)
parser.add_argument('dataset',type=Path)
parser.add_argument('examples',type=Path)
args=parser.parse_args()
weight=args.directory/'onnx/model_quantized.onnx'
raw=args.dataset.read_bytes().replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
dataset_sha256 = hashlib.sha256(raw).hexdigest()
assert dataset_sha256 == '5c287c5b88f8678bb24c37fd069493c1a253167a8d20c8f304a6abda495175e9'
data=json.loads(raw)
examples=json.loads(args.examples.read_text(encoding='utf8'))
process=psutil.Process()
base=process.memory_info().rss
options=ort.SessionOptions()
options.intra_op_num_threads=2
options.inter_op_num_threads=1
started=time.perf_counter()
tokenizer=Tokenizer.from_file(str(args.directory/'tokenizer.json'))
tokenizer.enable_truncation(128)
tokenizer.enable_padding(pad_id=tokenizer.token_to_id('[PAD]') or 0)
engine=ort.InferenceSession(str(weight),options,providers=['CPUExecutionProvider'])
inputs={item.name for item in engine.get_inputs()}
startup_ms=(time.perf_counter()-started)*1000

def embed(texts):
 vectors=[]
 for offset in range(0,len(texts),16):
  batch=tokenizer.encode_batch(texts[offset:offset+16])
  values={'input_ids':np.array([b.ids for b in batch],dtype=np.int64),
    'attention_mask':np.array([b.attention_mask for b in batch],dtype=np.int64),
    'token_type_ids':np.array([b.type_ids for b in batch],dtype=np.int64)}
  output=engine.run(None,{k:v for k,v in values.items() if k in inputs})[0]
  mask=values['attention_mask'][...,None]
  pooled=(output*mask).sum(axis=1)/np.maximum(1,mask.sum(axis=1)) if output.ndim==3 else output
  vectors.append(pooled/np.maximum(1e-12,np.linalg.norm(pooled,axis=1,keepdims=True)))
 return np.concatenate(vectors)

started=time.perf_counter()
labels=list(examples)
counts=[]
prototype_text=[]
for label in labels:
 counts.append(len(examples[label]))
 prototype_text.extend(examples[label])
prototypes=embed(prototype_text)
clinical=embed([row[0] for row in data['intents']])
centroids=[]
start=0
for size in counts:
 c=prototypes[start:start+size].mean(axis=0)
 centroids.append(c/max(1e-12,np.linalg.norm(c)))
 start+=size
matrix=clinical@np.array(centroids).T
confusion={}
correct=0
for (_,expected),row in zip(data['intents'],matrix):
 actual=labels[int(row.argmax())]
 confusion.setdefault(expected,Counter())[actual]+=1
 correct+=actual==expected

intent_f1 = {}
for label in set(confusion) | {label for row in confusion.values() for label in row}:
    tp_label = confusion.get(label, {}).get(label, 0)
    expected = sum(confusion.get(label, {}).values())
    predicted = sum(row.get(label, 0) for row in confusion.values())
    intent_f1[label] = 2 * tp_label / max(1, expected + predicted)

all_texts=list(dict.fromkeys(text for q,topics,_ in data['retrieval'] for text in [q,*topics]))
vectors=dict(zip(all_texts,embed(all_texts)))
tp=fp=fn=0
for query,topics,labels_expected in data['retrieval']:
 scores=[float(vectors[query]@vectors[topic]) for topic in topics]
 best=max(scores,default=0)
 # Fixed conservative settings for the first evaluation, no holdout calibration.
 actual={i for i in sorted(range(len(topics)),key=lambda i:-scores[i])[:4] if scores[i]>=.5 and best-scores[i]<=.06}
 expected=set(labels_expected)
 tp+=len(actual&expected)
 fp+=len(actual-expected)
 fn+=len(expected-actual)
latency=[]
for query,topics,_ in data['retrieval'][:15]:
 clock=time.perf_counter()
 embed([query,*topics])
 latency.append((time.perf_counter()-clock)*1000)
print(json.dumps({'model':args.directory.name,'datasetSha256':dataset_sha256,'bytes':weight.stat().st_size,'startup_ms':startup_ms,
 'rss_delta_bytes':process.memory_info().rss-base,'batch_ms':(time.perf_counter()-started)*1000,
 'warm_p50_ms':float(np.percentile(latency,50)),'warm_p95_ms':float(np.percentile(latency,95)),
 'intent':{'cases':len(data['intents']),'correct':correct,'accuracy':correct/len(data['intents']), 'macroF1':sum(intent_f1.values())/len(intent_f1),'confusion':confusion},
 'retrieval':{'tp':tp,'fp':fp,'fn':fn,'precision':tp/max(1,tp+fp),'recall':tp/max(1,tp+fn),'f1':2*tp/max(1,2*tp+fp+fn)}},indent=2))
