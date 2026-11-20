"""A seeded, synthetic corpus of financial and regulatory documents, with questions that need one, two or many documents.
Everything is invented for this lab. Company, regulator and person names are fictional."""
import random

R = random.Random(2026)
COMPANIES = ["Northbridge Capital", "Halden Group", "Orion Data Services", "Marlowe Insurance", "Cobalt Bank", "Sable Asset Management",
             "Verity Payments", "Quill Securities", "Bramwell Holdings", "Tidewater Credit", "Lumen Clearing", "Ashgrove Trust",
             "Pallas Leasing", "Redfern Markets", "Kestrel Brokers", "Ironwood Finance", "Solace Mutual", "Harlow Custody",
             "Fenwick Lending", "Granite Re"]
ALIASES = {n: [n + " plc", n + " Ltd", n.upper(), n.split()[0]] for n in COMPANIES}
REGULATORS = {"FCA": "Financial Conduct Authority", "PRA": "Prudential Regulation Authority", "SEC": "Securities and Exchange Commission", "ECB": "European Central Bank"}
RISKS = ["liquidity risk", "cyber risk", "credit risk", "climate risk", "model risk", "operational risk", "conduct risk"]
PEOPLE = ["Ada Morrow", "Ben Carrow", "Cleo Hartman", "Dev Rao", "Elin Voss", "Farid Nasser", "Gwen Ibarra", "Hugo Lind"]


def build():
    docs, facts = [], {}
    parent, regulator, risks, supplier, fines = {}, {}, {}, {}, {}
    top = COMPANIES[:6]                              # groups at the top of the structure
    for c in COMPANIES:
        if c in top:
            parent[c] = None
        else:
            parent[c] = R.choice(top)
        regulator[c] = R.choice(list(REGULATORS))
        risks[c] = R.sample(RISKS, 2)
        supplier[c] = R.choice([x for x in COMPANIES if x != c])
    for c in top:
        if R.random() < 0.8:
            fines[c] = (R.choice(list(REGULATORS)), R.choice([4, 8, 12, 20, 35]), R.choice(["reporting failures", "weak controls", "late disclosure", "market conduct"]))
    d = 0
    def add(kind, text, companies):
        nonlocal d
        d += 1
        docs.append({"id": "D%03d" % d, "kind": kind, "text": text, "companies": companies})
        return "D%03d" % d
    ev = {}
    for c in COMPANIES:
        alias = R.choice(ALIASES[c][:2])
        p = parent[c]
        s1 = f"{alias} is a financial services firm headquartered in {R.choice(['London', 'Dublin', 'Frankfurt', 'New York'])}."
        s2 = (f"It is a wholly owned subsidiary of {p}." if p else "It is the parent company of its group.")
        s3 = f"Its principal regulator is the {regulator[c]}. Management identifies {risks[c][0]} and {risks[c][1]} as principal risks."
        ev[("profile", c)] = add("filing", " ".join([s1, s2, s3]), [c])
        ev[("supplier", c)] = add("contract", f"{c} relies on {supplier[c]} for settlement and data processing under a three year agreement.", [c, supplier[c]])
    for c, (reg, m, why) in fines.items():
        ev[("fine", c)] = add("notice", f"In 2025 the {reg} fined {c} {m} million pounds for {why}. {c} accepted the findings and agreed a remediation plan.", [c])
    for i in range(30):                              # noise: generic commentary that mentions risks and regulators
        c = R.choice(COMPANIES)
        ev[("note", i)] = add("commentary", f"Analysts note that {R.choice(RISKS)} remains a sector wide concern. {R.choice(list(REGULATORS))} guidance on {R.choice(['capital buffers', 'reporting', 'outsourcing', 'stress testing'])} is expected to affect firms such as {c} later this year.", [c])
    qs = []
    for c in COMPANIES:
        qs.append({"type": "single", "q": f"Who is the principal regulator of {c}?", "answer": REGULATORS[regulator[c]] , "key": regulator[c], "gold": [ev[("profile", c)]]})
    for c in COMPANIES:
        p = parent[c]
        if p and p in fines:
            reg, m, why = fines[p]
            qs.append({"type": "multi", "q": f"Which regulator fined the parent company of {c}?", "answer": REGULATORS[reg], "key": reg, "gold": [ev[("profile", c)], ev[("fine", p)]]})
    for c in COMPANIES[6:12]:
        s = supplier[c]
        qs.append({"type": "multi", "q": f"What does the supplier of {c} depend on for its own regulator?", "answer": REGULATORS[regulator[s]], "key": regulator[s], "gold": [ev[("supplier", c)], ev[("profile", s)]]})
    for c, (reg, m, why) in fines.items():
        qs.append({"type": "lookup", "q": f"Which firm was fined {m} million pounds for {why}?", "answer": c, "key": c, "gold": [ev[("fine", c)]]})
    facts = {"parent": parent, "regulator": regulator, "risks": risks, "supplier": supplier, "fines": fines}
    return docs, qs, facts


def chunks(docs, size=2, overlap=1, ctx=False):
    """Sentence-window chunks: `size` sentences, stepping by size - overlap. Each chunk remembers its document."""
    out = []
    for d in docs:
        sents = [s.strip() + "." for s in d["text"].replace("..", ".").split(".") if s.strip()]
        step = max(1, size - overlap)
        for i in range(0, len(sents), step):
            piece = " ".join(sents[i:i + size])
            if ctx: piece = f"[{d['companies'][0]}] " + piece        # contextual retrieval: name the subject in every chunk
            out.append({"id": f"{d['id']}#{i // step}", "doc": d["id"], "text": piece})
            if i + size >= len(sents):
                break
    return out


if __name__ == "__main__":
    docs, qs, facts = build()
    from collections import Counter
    print(len(docs), "documents,", sum(len(d["text"].split()) for d in docs), "words")
    print(Counter(q["type"] for q in qs), "questions")
    for k in (1, 2, 4):
        print(f"chunk size {k} sentences ->", len(chunks(docs, k, 1 if k > 1 else 0)), "chunks")
