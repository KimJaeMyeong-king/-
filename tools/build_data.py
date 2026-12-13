#!/usr/bin/env python3
"""Build the app's data files from public-domain / CC-BY sources.

Usage: python3 tools/build_data.py SRC_DIR OUT_DIR [--skip=calvin]
SRC_DIR must hold clones of:
  tb/            thiagobodruk/bible            (개역한글 ko_krv, KJV, ASV)
  STEPBible-Data/ STEPBible/STEPBible-Data     (TAHOT, TAGNT, TBESH, TBESG, TEHMC, TEGMC)
  bible_databases/ scrollmapper/bible_databases (openbible.info cross references)
  pcd/           thefrenchpressed/pillar-commentary-data (public-domain commentaries)
"""
import glob, gzip, json, os, re, sqlite3, sys
from collections import defaultdict

SRC, OUT = sys.argv[1], sys.argv[2]
SKIP = set(a[7:] for a in sys.argv[3:] if a.startswith("--skip="))  # e.g. --skip=calvin
os.makedirs(OUT, exist_ok=True)

STEP = "Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Neh Est Job Psa Pro Ecc Sng Isa Jer Lam Ezk Dan Hos Jol Amo Oba Jon Mic Nam Hab Zep Hag Zec Mal Mat Mrk Luk Jhn Act Rom 1Co 2Co Gal Eph Php Col 1Th 2Th 1Ti 2Ti Tit Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Rev".split()
USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split()
ENG = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"]
SIDX = {s: i for i, s in enumerate(STEP)}
EIDX = {s: i for i, s in enumerate(ENG)}

def load(p):
    return json.load(open(p, encoding="utf-8-sig"))

def write(name, obj):
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(raw)
    return len(raw)

# ---------- translations ----------
VERS = {"krv": "ko_krv", "kjv": "en_kjv", "asv": "en_asv"}
texts = {k: load(f"{SRC}/tb/json/{v}.json") for k, v in VERS.items()}

# ---------- morphology (Korean) ----------
KO = {
 "Function": {"Noun":"명사","Verb":"동사","Adjective":"형용사","Adverb":"부사","Conjunction":"접속사","Preposition":"전치사",
   "Particle":"불변화사","Pronoun":"대명사","Suffix":"접미사(인칭어미)","Definite article":"정관사","Personal pronoun":"인칭대명사",
   "Possessive pronoun":"소유대명사","Demonstrative pronoun":"지시대명사","Relative pronoun":"관계대명사","Reflexive pronoun":"재귀대명사",
   "Reciprocal pronoun":"상호대명사","Interrogative pronoun":"의문대명사","Indefinite pronoun":"부정(不定)대명사","Correlative pronoun":"상관대명사",
   "Correlative or Interrogative pronoun":"상관/의문대명사","Interjection":"감탄사","Negative Particle":"부정 불변화사",
   "Interrogative Particle":"의문 불변화사","Particle or Disjunctive":"불변화사","Indeclinable Proper Noun":"고유명사(격변화 없음)",
   "Indeclinable Noun of Other type":"명사(격변화 없음)","Aramaic transliterated word":"아람어 음역어","Adverb or adverb and particle combined":"부사",
   "Demonstrative pronoun+Conjunction":"지시대명사+접속사"},
 "Form": {"Common":"보통명사","Proper":"고유명사","Gentilic":"민족/지명형","Title":"칭호","Definite":"한정","Demonstrative":"지시",
   "Directional":"방향의 He","Interrogative":"의문","Negative":"부정","Numerical":"수사(기수)","Numerical position":"서수","Object indicator":"목적격 표지(אֵת)",
   "Paragogic Hé":"첨가 He","Paragogic Nun":"첨가 Nun","Personal":"인칭","Relative":"관계","Conditional":"조건","Interjection":"감탄",
   "Consecutive":"연속","Definite article (Hebrew)":"정관사","Definite article (Aramaic)":"정관사(아람어)",
   "Perfect":"완료형","Imperfect":"미완료형","Consecutive Perfect":"연속 완료형(와우+완료)","Consecutive Imperfect":"연속 미완료형(와우+미완료)",
   "Conjunction+Imperfect":"접속사+미완료형","Imperative":"명령형","Infinitive":"부정사","Participle":"분사","Participle passive":"수동 분사"},
 "Stem": {"Qal":"칼(Qal)","Niphal":"니팔(Niphal)","Piel":"피엘(Piel)","Pual":"푸알(Pual)","Hiphil":"히필(Hiphil)","Hophal":"호팔(Hophal)",
   "Hithpael":"히트파엘(Hithpael)","Hitpael":"히트파엘(Hithpael)","Polal":"폴랄(Polal)","Peal":"프알(Peal)","Peil":"프일(Peil)","Pael":"파엘(Pael)",
   "Aphel":"아펠(Aphel)","Haphel":"하펠(Haphel)","Shaphel":"샤펠(Shaphel)","Hishtaphel":"히쉬타펠(Hishtaphel)","Ishtaphel":"이쉬타펠(Ishtaphel)",
   "Hitpeel":"히트프엘(Hitpeel)","Hitpaal":"히트파알(Hitpaal)","Hothpaal":"호트파알(Hothpaal)","Nithpael":"니트파엘(Nithpael)","Tiphil":"티필(Tiphil)"},
 "Action": {"Simple":"단순","Causative/declarative":"사역","Intensive/resultive/transtive":"강의"},
 "Voice": {"Active":"능동태","Passive":"수동태","Middle":"중간태","Reflexive/iterative":"재귀/반복","Middle or Passive":"중간/수동태",
   "Middle Deponent":"중간태 디포넌트","Passive Deponent":"수동태 디포넌트","Middle or Passive Deponent":"중간/수동 디포넌트",
   "impersonal active":"비인칭 능동","indefinite voice":"태 불명"},
 "Tense": {"Present":"현재","Imperfect":"미완료","Future":"미래","Aorist":"부정과거","Perfect":"완료","Pluperfect":"과거완료",
   "2nd Aorist":"제2부정과거","2nd Future":"제2미래","2nd Perfect":"제2완료","2nd Pluperfect":"제2과거완료","2nd Present":"현재",
   "indefinite tense":"시제 불명","Past/present":"과거/현재","Future/present":"미래/현재","Present/future":"현재/미래"},
 "Mood": {"Indicative":"직설법","Subjunctive":"가정법","Optative":"희구법","Imperative":"명령법","Cohortative":"권유법","Jussive":"지시법(간접명령)",
   "jussive":"지시법(간접명령)","Indicative/cohortative":"직설/권유법","Indicative/jussive":"직설/지시법"},
 "Person": {"First":"1인칭","Second":"2인칭","Third":"3인칭","1st":"1인칭","2nd":"2인칭","3rd":"3인칭","1st Person":"1인칭","2nd Person":"2인칭",
   "2nd Plural":"2인칭 복수","2nd Singular":"2인칭 단수"},
 "Gender": {"Masculine":"남성","Feminine":"여성","Neuter":"중성","Either gender":"통성(남/여)","Location":"지명","Title":"칭호"},
 "Number": {"Singular":"단수","Plural":"복수","Dual":"쌍수"},
 "State": {"Absolute":"절대형","Construct":"연계형","Definite":"한정형"},
 "Case": {"Nominative":"주격","Genitive":"속격","Dative":"여격","Accusative":"대격(목적격)","Vocative":"호격"},
 "Name type": {"Gentilic":"민족명","Individual":"인명","Individual Gentilic":"인명(민족)","Location":"지명","Location Gentilic":"지명(민족)",
   "Person Gentilic":"인명(민족)","Person name Transcribed from Aramaic":"인명(아람어 음역)","Title":"칭호","Title Gentilic":"칭호(민족)","Type":"고유명사"},
 "Original language": {"Transcribed from Hebrew":"히브리어 음역","Transcribed from Aramaic":"아람어 음역","Title Transcribed from Aramaic":"아람어 칭호 음역"},
 "Name in Original language": {"Title Transcribed from Hebrew":"히브리어 칭호 음역","Title Transcribed from Aramaic":"아람어 칭호 음역"},
 "Adj.Numb.": {"Indeclinable Numeral":"격변화 없는 수사"},
 "Extra": {"Comparative":"비교급","Superlative":"최상급","Interrogative":"의문","Negative":"부정","Numeral":"수사","Contracted form":"축약형",
   "Attic Greek form":"앗티카형","Indeclinable Letter":"문자","Abbreviated":"약어","Abbreviated Numeral":"약어 수사","Aeolic":"아이올리스형",
   "Apocopated form":"어미탈락형","IRRegular or impure form":"불규칙형","Transitive":"타동사"},
}
LABEL = {"Function":"품사","Form":"형태","Stem":"어간","Action":"의미","Voice":"태","Tense":"시제","Mood":"법","Person":"인칭",
         "Gender":"성","Number":"수","State":"상태","Case":"격","Name type":"고유명사","Extra":"기타","Adj.Numb.":"수사",
         "Original language":"원어","Name in Original language":"원어","Indeclinable":"격변화"}

def parse_morph_file(path):
    out = {}
    for line in open(path, encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if len(p) < 2 or "=" not in p[1] or " " in p[0] or not p[0]:
            continue
        fields = []
        for part in re.split(r";", p[1]):
            part = part.strip().strip(")")
            if "=" not in part:
                continue
            # "Stem=Qal (hence Action=Simple" / "Form=Perfect (hence Tense=Past/present"
            m = re.match(r"([^=]+)=([^(]*)(?:\(hence (.*))?$", part)
            if not m:
                continue
            k, v, extra = m.group(1).strip(), m.group(2).strip(), m.group(3)
            fields.append((k, v))
            if extra and "=" in extra:
                k2, v2 = extra.split("=", 1)
                fields.append((k2.strip(), v2.strip()))
        if fields:
            out[p[0]] = fields
    return out

def ko_morph(fields):
    res = []
    for k, v in fields:
        if not v:
            continue
        kv = KO.get(k, {}).get(v, v)
        res.append([LABEL.get(k, k), kv])
    return res

MORPH_SRC = {}
for f in glob.glob(f"{SRC}/STEPBible-Data/Morphology codes/*.txt"):
    MORPH_SRC.update(parse_morph_file(f))
used_morph = {}

def morph_id(code):
    if code not in used_morph:
        used_morph[code] = ko_morph(MORPH_SRC.get(code, [])) or [["코드", code]]
    return code

# ---------- original language ----------
orig = [defaultdict(lambda: defaultdict(list)) for _ in range(66)]
REF = re.compile(r"^([1-3A-Z][a-z]{2})\.(\d+)\.(\d+)(?:\([^)]*\))?#\d+=(\S*)")
HEB_CANT = re.compile(r"[\u0591-\u05AF\u05BD\u05C0\u05C3]")  # cantillation & meteg

def clean_strong(s):
    s = s.strip().strip("{}")
    return s

for f in sorted(glob.glob(f"{SRC}/STEPBible-Data/Translators Amalgamated OT+NT/TAHOT*.txt")):
    for line in open(f, encoding="utf-8"):
        m = REF.match(line)
        if not m:
            continue
        b, c, v, typ = m.groups()
        if typ.startswith("K"):
            continue
        p = line.rstrip("\n").split("\t")
        heb = HEB_CANT.sub("", p[1]).replace("/", "").replace("\\", "")
        translit = p[2].replace("/", "").replace(".", "")
        gloss = p[3].replace("/", "").strip()
        strongs = [clean_strong(x) for x in re.split(r"/", p[4].split("\\")[0])]
        main = next((clean_strong(x) for x in re.findall(r"\{([^}]+)\}", p[4])), strongs[-1] if strongs else "")
        gram = p[5].split("\\")[0].split("/")
        lang = gram[0][:1] if gram and gram[0] else "H"
        codes = [g if i == 0 else lang + g for i, g in enumerate(gram)]
        segs = []
        for i, s in enumerate(strongs):
            code = codes[i] if i < len(codes) else ""
            segs.append([s, morph_id(code) if code else ""])
        orig[SIDX[b]][int(c)][int(v)].append([heb, translit, gloss, main, segs])

for f in sorted(glob.glob(f"{SRC}/STEPBible-Data/Translators Amalgamated OT+NT/TAGNT*.txt")):
    for line in open(f, encoding="utf-8"):
        m = REF.match(line)
        if not m:
            continue
        b, c, v, typ = m.groups()
        if "N" not in typ and "K" not in typ:
            continue
        p = line.rstrip("\n").split("\t")
        gm = re.match(r"(.*?)\s*\((.*)\)\s*$", p[1])
        grk, translit = (gm.group(1), gm.group(2)) if gm else (p[1], "")
        gloss = p[2].strip()
        segs = []
        for part in p[3].split(" + "):
            st, _, code = part.partition("=")
            segs.append([st.strip(), morph_id(code.strip())])
        main = segs[0][0]
        w = [grk, translit, gloss, main, segs]
        if "N" not in typ:
            w.append(1)  # TR / KJV-only word
        orig[SIDX[b]][int(c)][int(v)].append(w)

# ---------- lexicon ----------
lex = {}
for f in glob.glob(f"{SRC}/STEPBible-Data/Lexicons/TBES*.txt"):
    for line in open(f, encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if len(p) < 8 or not re.match(r"^[HG]\d{4}", p[0]):
            continue
        key = p[1].split("=")[0].strip()
        if not re.match(r"^[HG]\d{4}[A-Za-z]?$", key):
            continue
        defin = re.sub(r"<ref='[^']*'>([^<]*)</ref>", r"\1", p[7]).strip()
        lex[key] = [p[3], p[4], p[5], p[6], defin]
print("lexicon", len(lex))

# ---------- cross references ----------
xref = [defaultdict(list) for _ in range(66)]
for f in sorted(glob.glob(f"{SRC}/bible_databases/formats/sqlite/extras/cross_references_*.db")):
    for fb, fc, fv, tb, tc, tv, te, votes in sqlite3.connect(f).execute(
            "select from_book,from_chapter,from_verse,to_book,to_chapter,to_verse_start,to_verse_end,votes from cross_references"):
        if votes is None or votes < 1 or fb not in EIDX or tb not in EIDX:
            continue
        xref[EIDX[fb]][f"{fc}:{fv}"].append((votes, EIDX[tb], tc, tv, te if te and te != tv else 0))

# ---------- commentaries ----------
COMS = [c for c in ["scofield", "gaebelein", "fbmeyer", "calvin"] if c not in SKIP]
def load_com(cid, bi):
    out = {}
    for f in glob.glob(f"{SRC}/pcd/c/{cid}/{USFM[bi]}/*.json"):
        ch = load(f)["chapter"]
        ent = {}
        if ch.get("introduction"):
            ent["i"] = ch["introduction"]
        for x in ch.get("content", []):
            t = "\n\n".join(y.get("text", "") for y in x.get("content", []) if isinstance(y, dict)).strip()
            if t:
                ent.setdefault("v", {})[str(x.get("number"))] = t
        if ent:
            out[os.path.basename(f)[:-5]] = ent
    return out

# ---------- Korean glosses ----------
KOG = {}
_kp = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ko_glosses.tsv")
for line in open(_kp, encoding="utf-8"):
    if line.startswith("#") or "\t" not in line:
        continue
    en, ko = line.rstrip("\n").split("\t", 1)
    KOG[en] = ko
lexbase = defaultdict(list)
for k in lex:
    lexbase[k[:5]].append(k)
def lex_key(sid):
    if sid in lex:
        return sid
    c = lexbase.get(sid[:5])
    return c[0] if c else None
for k, e in lex.items():
    e.append(KOG.get(e[3].strip(), ""))
write("lex.json", lex)
for bo in orig:
    for ch in bo.values():
        for words in ch.values():
            for w in words:
                k = lex_key(w[3])
                ko = KOG.get(lex[k][3].strip(), "") if k else ""
                tr = 1 if len(w) > 5 else 0
                en = w[2]
                w[2:] = [ko or en, w[3], w[4], tr, en]

# ---------- books ----------
books = []
total = 0
for bi in range(66):
    krv = texts["krv"][bi]
    nch = len(krv["chapters"])
    o = []
    for c in range(1, nch + 1):
        vv = orig[bi].get(c, {})
        mx = max(list(vv.keys()) + [0])
        o.append([vv.get(v, []) for v in range(1, mx + 1)])
    x = {}
    for k, lst in xref[bi].items():
        lst = sorted(set(lst), key=lambda t: -t[0])
        seen = set(); lst = [t for t in lst if not (t[1:] in seen or seen.add(t[1:]))]
        x[k] = [[t[1], t[2], t[3]] + ([t[4]] if t[4] else []) for t in lst[:12]]
    com = {}
    for cid in COMS:
        cc = load_com(cid, bi)
        if cc:
            com[cid] = cc
    data = {"t": {k: texts[k][bi]["chapters"] for k in VERS if k != "krv"}, "o": o, "x": x, "m": com}
    n = write(f"b{bi+1:02d}.json", data)
    total += n
    books.append({"id": USFM[bi], "ko": krv["name"], "en": ENG[bi], "ch": nch,
                  "vc": [len(ch) for ch in krv["chapters"]]})
print("books raw", total)
print("krv", write("krv.json", [b["chapters"] for b in texts["krv"]]))
json.dump({"books": books, "morph": used_morph,
           "versions": {"krv": "개역한글", "kjv": "KJV", "asv": "ASV (1901)"},
           "commentaries": {k: v for k, v in {"scofield": "스코필드 주석 (1917)", "gaebelein": "개블라인 주석", "fbmeyer": "F.B. 마이어 묵상 주석", "calvin": "칼빈 주석"}.items() if k in COMS}},
          open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("morph codes", len(used_morph))
