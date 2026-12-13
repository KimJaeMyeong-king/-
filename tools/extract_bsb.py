#!/usr/bin/env python3
"""BSB(베리안 표준역, 퍼블릭 도메인) USX에서 본문·소제목·예수님 말씀(wj) 위치를 뽑는다.
usage: extract_bsb.py USX_DIR OUT.json
out: {bookNo: {"t": [[verse texts per chapter]], "h": [[ch, v, heading]], "wj": {"c:v": [startFrac, endFrac, full]}}}
"""
import sys, json, re, os
import xml.etree.ElementTree as ET

CODES = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split()

def parse(path):
    root = ET.parse(path).getroot()
    st = {"ch": 0, "v": None, "pending": []}
    verses = {}      # (c,v) -> list of (text, wj)
    heads = []
    def emit(text, wj):
        if st["v"] is None or not text: return
        verses.setdefault((st["ch"], st["v"]), []).append((text, wj))
    def walk(el, wj=False):
        tag = el.tag; style = el.get("style", "")
        if tag == "note": return
        if tag == "chapter" and el.get("number"):
            st["ch"] = int(el.get("number")); st["v"] = None
        elif tag == "verse":
            if el.get("number"):
                n = re.match(r"\d+", el.get("number")).group()
                st["v"] = int(n)
                for h in st["pending"]: heads.append([st["ch"], st["v"], h])
                st["pending"] = []
            elif el.get("eid"):
                st["v"] = None
        elif tag == "para" and style in ("s1", "s2", "ms", "qa"):
            txt = "".join(el.itertext()).strip()
            if txt and style in ("s1", "s2"): st["pending"].append(txt)
            return
        elif tag == "para" and style in ("h", "toc1", "toc2", "toc3", "mt1", "mt2", "usfm", "id", "d", "r"):
            if style == "d" and st["v"] is None and st["ch"]:
                pass
            return
        iswj = wj or (tag == "char" and style == "wj")
        if el.text: emit(el.text, iswj)
        for c in el:
            walk(c, iswj)
            if c.tail: emit(c.tail, iswj)
    walk(root)
    return verses, heads

def extract(src):
    res = {}
    for bi, code in enumerate(CODES, 1):
        verses, heads = parse(os.path.join(src, code + ".usx"))
        chs = {}
        wj = {}
        for (c, v), parts in sorted(verses.items()):
            buf = []; cur = False
            for t, w in parts:
                if w != cur: buf.append("\u0001" if w else "\u0002"); cur = w
                buf.append(t)
            if cur: buf.append("\u0002")
            text = re.sub(r"\s+", " ", "".join(buf)).strip()
            text = re.sub("\u0001(\\s*)\u0002", r"\1", text).replace(" \u0002", "\u0002 ").strip()
            chs.setdefault(c, {})[v] = text
            # word-level fractions of words of Jesus
            words = []
            for t, w in parts:
                for tok in re.findall(r"\S+", t): words.append(w)
            if any(words):
                n = len(words); s = words.index(True); e = n - words[::-1].index(True)
                wj[f"{c}:{v}"] = [round(s / n, 3), round(e / n, 3), int(all(words[s:e]))]
        t = []
        for c in range(1, max(chs) + 1):
            row = chs.get(c, {})
            t.append([row.get(v, "") for v in range(1, (max(row) if row else 0) + 1)])
        res[bi] = {"t": t, "h": heads, "wj": wj}
    return res

def main(src, out):
    res = extract(src)
    json.dump(res, open(out, "w"), ensure_ascii=False)
    print("headings", sum(len(b["h"]) for b in res.values()), "wj verses", sum(len(b["wj"]) for b in res.values()))

if __name__ == "__main__":
    main(*sys.argv[1:3])
