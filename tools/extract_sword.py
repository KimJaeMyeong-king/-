#!/usr/bin/env python3
"""CrossWire SWORD 주석 모듈(zCom/zCom4, 퍼블릭 도메인)을 JSON으로 뽑는다.
usage: PYTHONPATH=<pysword 소스 폴더> extract_sword.py MODULE_DATA_DIR OUT.json
  예) .../modules/comments/zcom4/mhc/  (매튜 헨리 주석 전집)
out: {bookNo: {chapter: {startVerse: [html, endVerse]}}}  — 같은 본문이 이어지는 절은 한 항목으로 묶는다.
"""
import sys, json, re, hashlib, html as H
from pysword.bible import SwordBible
from pysword.canons import canons

def clean(t):
    t = re.sub(r'<note\b.*?</note>', '', t, flags=re.S)
    t = re.sub(r'<title[^>]*>(.*?)</title>', lambda m: '\n<h5>' + re.sub(r'<[^>]+>', '', m.group(1)).strip() + '</h5>\n', t, flags=re.S)
    t = re.sub(r'<hi type="italic">(.*?)</hi>', r'<i>\1</i>', t, flags=re.S)
    t = re.sub(r'<hi type="bold">(.*?)</hi>', r'<b>\1</b>', t, flags=re.S)
    t = re.sub(r'<hi type="super">(.*?)</hi>', r'<sup>\1</sup>', t, flags=re.S)
    t = re.sub(r'<(div|lb|p|milestone|chapter|verse)\b[^>]*/?>|</(div|p)>', '\n', t)
    t = re.sub(r'<(?!/?(i|b|sup|h5)>)[^>]+>', '', t)
    t = H.unescape(t).replace('<', '&lt;').replace('>', '&gt;')
    t = re.sub(r'&lt;(/?(i|b|sup|h5))&gt;', r'<\1>', t)
    t = re.sub(r'[ \t]+', ' ', t)
    return ''.join(p if p.startswith('<h5>') else '<p>' + p + '</p>' for p in (x.strip() for x in t.split('\n')) if p)

def main(path, out):
    drv = 'ztext4' if 'zcom4' in path else 'ztext'
    try:
        b = SwordBible(path, drv, 'kjv', 'utf-8', 'OSIS'); b.get(books=['Genesis'], chapters=[1], verses=[1], clean=False)
    except Exception:
        drv = 'ztext' if drv == 'ztext4' else 'ztext4'
        b = SwordBible(path, drv, 'kjv', 'utf-8', 'OSIS')
    books = canons['kjv']['ot'] + canons['kjv']['nt']
    res = {}
    for bi, bk in enumerate(books, 1):
        bd = {}
        for ci, vc in enumerate(bk[3], 1):
            prev = None; cd = {}; last = None
            for v in range(1, vc + 1):
                try: t = b.get(books=[bk[0]], chapters=[ci], verses=[v], clean=False).strip()
                except Exception: t = ''
                if not t: prev = None; continue
                h = hashlib.md5(t.encode()).hexdigest()
                if h == prev: cd[last][1] = v; continue
                prev = h; last = v; cd[v] = [t, v]
            if cd: bd[ci] = {v: [clean(e[0]), e[1]] for v, e in cd.items()}
        res[bi] = bd
    json.dump(res, open(out, 'w'), ensure_ascii=False)

if __name__ == '__main__':
    main(*sys.argv[1:3])
