"""Build a browser-sized Norwegian/English MiniLM index from pinned weights."""
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import onnx
import onnxruntime as ort
from tokenizers import Tokenizer

root = Path(__file__).resolve().parent
cache = Path(sys.argv[1])
cache.mkdir(exist_ok=True, parents=True)
out = root.parent / "web/public/model"
out.mkdir(parents=True, exist_ok=True)
base = "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/2c4055b12046f11709e9df2c122e59ffbdc2f900/"


def get(name, digest):
    target = cache / Path(name).name
    if not target.exists():
        urlretrieve(base + name, target)
    if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
        raise ValueError(name)
    return target


graph = onnx.load(get("onnx/model_int8.onnx", "d6ea442ff6a891daefed7c83b2f596fc5dc66bf697e4d006236f64f34bbcf4c8"))
data = json.loads(get("tokenizer.json", "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441").read_bytes())
vocab = data["model"]["vocab"]
# Retain common Latin subwords, including Norwegian characters. Remap both
# embedding rows and tokenizer IDs in the same order. All 12 layers stay intact.
indices = list(range(4)) + [i for i,(word,_) in enumerate(vocab)
                            if i>=4 and re.fullmatch(r"[▁a-zæøå0-9.,?!-]+",word)][:18000]
data["model"]["vocab"] = [vocab[i] for i in indices]
data["added_tokens"] = [t for t in data["added_tokens"] if t["id"]<4]
data["normalizer"] = None
tokenizer = Tokenizer.from_str(json.dumps(data))
tokenizer.save(str(out/"tokens.json"))
weight = next(w for w in graph.graph.initializer if w.name=="embeddings.word_embeddings.weight_quantized")
weight.CopyFrom(onnx.numpy_helper.from_array(onnx.numpy_helper.to_array(weight)[indices],weight.name))
raw = graph.SerializeToString()
size = 8*1024*1024
parts = []
for i in range(0,len(raw),size):
    part = raw[i:i+size]
    name = hashlib.sha256(part).hexdigest()[:16]+".bin"
    (out/name).write_bytes(part)
    parts.append(name)

options = ort.SessionOptions()
options.intra_op_num_threads = 2
session = ort.InferenceSession(raw,options,providers=["CPUExecutionProvider"])
labels, vectors = [], []
for label, examples in json.loads((root/"examples.json").read_text(encoding="utf8")).items():
    for example in examples:
        ids = np.array([tokenizer.encode(example.lower()).ids], dtype=np.int64)
        hidden = session.run(None,dict(input_ids=ids,attention_mask=np.ones_like(ids),
                                       token_type_ids=np.zeros_like(ids)))[0]
        vec = hidden[0].mean(axis=0)
        vectors.append(vec/np.linalg.norm(vec))
        labels.append(label)
np.array(vectors,dtype="<f4").tofile(out/"vectors.bin")
(out/"index.json").write_text(json.dumps(dict(parts=parts,labels=labels)))
(out/"LICENSE.txt").write_bytes((root/"LICENSE.txt").read_bytes())
(out/"NOTICE.txt").write_bytes((root/"NOTICE.txt").read_bytes())
print(len(labels),"examples,",len(raw),"model bytes")
(out/"ORT-LICENSE.txt").write_bytes((root/"ORT-LICENSE.txt").read_bytes())
