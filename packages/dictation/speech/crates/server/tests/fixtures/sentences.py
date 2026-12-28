"""Writes sentences.json with Supertone's own splitter: python sentences.py <folder of its py/helper.py, as supertonic_helper.py>"""
import json, random, re, sys, types
sys.modules["onnxruntime"] = types.SimpleNamespace(InferenceSession=object, SessionOptions=object)
sys.path.insert(0, sys.argv[1])
from supertonic_helper import chunk_text
texts = ["Hello.", "Hello. World!", "Ask Dr. Smith. He knows. Mr. T. too.", "J. R. R. Tolkien wrote it. Yes.", "a A. Next", "xA. Next one", "_B. Next",
         "One\n\nTwo\n \nThree\nfour", "One.\nTwo", "Really?! Yes... ok. fine", "e.g. this. i.e. that. etc. and so on.", "3.14 is pi. v1.2.3 is out.",
         "  lead and trail.  ", "Wait!\u00a0Now.", "日本語です。次。 はい", "\"Quoted.\" Then more. (Paren.) End", "Acme Inc. grew. Main St. is long. Ph.D. work.",
         "One.\n\n\n\nTwo.\r\n\r\nThree.", "Tab.\tTab", "É. Next", "no end", "! ! !", ". . .", "A.", "Plan B. Then C.", "Yes.\x1fNo.", "a.\u2003b. c", "\n\n", "x\n\n."]
rng = random.Random(1)
bits = ["Dr.", "Mr.", "A.", "ok.", "Go!", "Why?", "word", "etc.", "x", "\n", "\n\n", " ", "  ", "\t", "é", "St.", "B", "."]
texts += ["".join(rng.choice(bits) + rng.choice(["", " ", " "]) for _ in range(rng.randint(2, 14))) for _ in range(300)]
json.dump([[t, [p for p in chunk_text(t, max_len=0) if p.strip()]] for t in texts], open(__file__.replace(".py", ".json"), "w"), ensure_ascii=False, indent=0)
