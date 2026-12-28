"""Independent black-box checks against the supplied gold labels and raw documents.

Run with python3 tests/oracle.py < cases.json. The oracle has no product imports.
"""
import json
import re
import sys
from datetime import date
from decimal import Decimal
from fractions import Fraction


def _same_ids(actual, expected):
    return (isinstance(actual, list) and len(set(actual)) == len(actual)
            and set(actual) == set(expected))


UNIT = r"clips|items|cases|records|examples|queries|images|trials"


def _cells(line):
    line = line.strip(" \t")
    parts = [part.strip(" \t") for part in line.removeprefix("|").removesuffix("|").split("|")]
    if len(parts) != 4:
        raise ValueError("expected exactly four cells")
    return parts


def _grid(lines, claim):
    if len(lines) == 3:
        if not all(re.fullmatch(r":?-{3,}:?", part) for part in _cells(lines[1])):
            raise ValueError("invalid alignment row")
    elif len(lines) != 2:
        raise ValueError("invalid grid height")
    header, data = _cells(lines[0]), _cells(lines[-1])
    if header[:2] != [claim["study"], claim["split"]] or set(header[2:]) != {claim["a"], claim["b"]}:
        raise ValueError("wrong study, split or model pair")
    denominator = re.fullmatch(rf"([0-9]+)[ \t]+({UNIT})", data[1])
    if data[0] != "Exact matches" or not denominator or not all(re.fullmatch(r"[0-9]+", v) for v in data[2:]):
        raise ValueError("invalid exact match grid")
    n, unit = denominator.groups()
    return {i + 1: (header[i], int(data[i]), int(n), unit) for i in (2, 3)}


def _narrative(quote, claim):
    # Anchor the text to the claim itself. The second clause may inherit context
    # only from the first clause of this exact block.
    model = "|".join(re.escape(claim[k]) for k in ("a", "b"))
    scope = r"[ \t]+".join(re.escape(claim[k]) for k in ("study", "split"))
    start = rf"({model})[ \t]+matched[ \t]+([0-9]+)[ \t]+(?:out[ \t]+)?of[ \t]+"
    full = re.compile(start + rf"(?:the[ \t]+)?([0-9]+)[ \t]+{scope}[ \t]+({UNIT})\.")
    same = re.compile(start + rf"the[ \t]+same[ \t]+([0-9]+)(?:[ \t]+({UNIT}))?\.")
    text = quote.strip(" \t")
    first = full.match(text)
    if not first:
        raise ValueError("missing explicit study and split")
    a, hits, n, unit = first.groups()
    values = {1: (a, int(hits), int(n), unit)}
    if first.end() == len(text):
        return values
    gap = re.match(r"[ \t]*\n[ \t]*|[ \t]+", text[first.end():])
    if not gap:
        raise ValueError("missing sentence break")
    rest = text[first.end() + gap.end():]
    second = full.fullmatch(rest) or same.fullmatch(rest)
    if not second:
        raise ValueError("invalid second clause")
    b, other, total, label = second.groups()
    if a == b or int(n) != int(total) or (label and label != unit):
        raise ValueError("inconsistent paired clauses")
    values[2] = (b, int(other), int(total), unit)
    return values


def _block(quote, form, claim):
    if form in ('parallel', 'tall'):
        from extended_oracle import block
        return block(quote,form,claim)
    lines = quote.split("\n")
    if form == "grid":
        return _grid(lines, claim)
    if form == "narrative":
        return _narrative(quote, claim)
    if form != "row" or len(lines) != 1:
        raise ValueError("invalid evidence format or height")
    fields = _cells(quote)
    if fields[:2] != [claim["study"], claim["split"]]:
        raise ValueError("wrong study or split")
    pair = re.fullmatch(r"([0-9]+)(?:[ \t]*[/⁄][ \t]*|[ \t]+of[ \t]+)([0-9]+)", fields[3])
    if not pair:
        raise ValueError("malformed count")
    hits, n = map(int, pair.groups())
    return {4: (fields[2], hits, n, None)}


def _evidence(citation, doc, claim, retired):
    """Recover one observation from the supplied source text."""
    if doc["kind"] not in ("paper", "correction") or doc["id"] in retired:
        raise ValueError("non-authoritative or replaced source")
    if date.fromisoformat(doc["day"]) > date.fromisoformat(claim["asOf"]):
        raise ValueError("source after cutoff")
    route = "archive" if doc["body"] is None else "primary"
    if citation["route"] != route:
        raise ValueError("wrong retrieval route")
    text = doc["body"] if route == "primary" else doc.get("archive")
    if not isinstance(text, str):
        raise ValueError("unavailable source")
    page, line, end, column = (citation[k] for k in ("page", "line", "endLine", "column"))
    if any(type(i) is not int or i < 1 for i in (page, line, end, column)) or end < line:
        raise ValueError("invalid evidence position")
    pages = text.split("\f")
    if page > len(pages):
        raise ValueError("page outside source")
    lines = pages[page - 1].replace("\r\n", "\n").split("\n")
    if end > len(lines):
        raise ValueError("line outside page")
    quote = "\n".join(lines[line - 1:end])
    if quote != citation["quote"]:
        raise ValueError("nonverbatim quote")
    observed = _block(quote, citation["format"], claim)
    if column not in observed or observed[column][0] != citation["model"]:
        raise ValueError("wrong model or column")
    if any(not 0 <= h <= n or not 1 <= n <= 10**9 for _, h, n, _ in observed.values()):
        raise ValueError("count outside bounds")
    _, hits, n, unit = observed[column]
    if any(type(citation[k]) is not int for k in ("hits", "n")) or (hits, n) != (citation["hits"], citation["n"]):
        raise ValueError("citation count differs from quote")
    if citation.get("unit") != unit or citation.get("cohort") != doc.get("cohort"):
        raise ValueError("incorrect unit or cohort")
    return unit


def _check(case):
    claim, gold, answer = (case[k] for k in ("claim", "gold", "response"))
    errors = []
    if answer["verdict"] != gold["verdict"]:
        errors.append("wrong verdict")
    if not _same_ids(answer["sources"], gold["sources"]):
        errors.append("wrong or repeated source")
    if answer["verdict"] == "abstain":
        if answer["sources"] or answer["citations"] != [] or any(
            answer.get(k) is not None for k in ("counts", "n", "diff", "delta", "exact")
        ):
            errors.append("abstention asserts evidence")
        if not isinstance(answer.get("reason"), str) or not answer["reason"].strip():
            errors.append("missing abstention reason")
        return errors

    rows = answer["citations"]
    models = (claim["a"], claim["b"])
    if len(set(models)) != 2 or {c["model"] for c in rows} != set(models):
        return errors + ["expected citations for both requested models only"]
    if len({(c["id"], c["page"], c["line"], c["column"]) for c in rows}) != len(rows):
        errors.append("repeated citation location")
    if not _same_ids(answer["sources"], [c["id"] for c in rows]):
        errors.append("citation IDs disagree with sources")
    included = [d for d in case["docs"] if date.fromisoformat(d["day"]) <= date.fromisoformat(claim["asOf"])]
    docs = {d["id"]: d for d in included}
    if len(docs) != len(included):
        return errors + ["ambiguous document ID"]
    retired = {d["replaces"] for d in docs.values() if d["kind"] == "correction"
               and d.get("replaces") and date.fromisoformat(d["day"]) <= date.fromisoformat(claim["asOf"])}
    units = set()
    for c in rows:
        try:
            units.add(_evidence(c, docs[c["id"]], claim, retired))
        except ValueError as issue:
            errors.append(f'{c["model"]}: {issue}')
    if len(units - {None}) > 1:
        errors.append("inconsistent measurement units")
    if errors:
        return errors
    if len({docs[c["id"]].get("cohort") for c in rows}) != 1:
        errors.append("different cohorts")
    observations = [{c["hits"] for c in rows if c["model"] == m} for m in models]
    if any(len(values) != 1 for values in observations):
        return errors + ["conflicting counts for the same model"]
    counts = [next(iter(values)) for values in observations]
    n = rows[0]["n"]
    if (answer["counts"] != counts or any(type(v) is not int for v in answer["counts"])
            or gold.get("counts", counts) != counts):
        errors.append("wrong or reversed hit counts")
    if (type(answer["n"]) is not int or any(c["n"] != n for c in rows)
            or not n == answer["n"] == gold.get("n", n)):
        errors.append("inconsistent denominator")
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]{1,3})?", claim["min"]) or not 0 <= Decimal(claim["min"]) <= 100:
        return errors + ["invalid threshold"]
    diff = counts[0] - counts[1]
    if type(answer["diff"]) is not int or answer["diff"] != diff:
        errors.append("wrong signed hit difference")
    margin = Fraction(100 * diff, n)
    expected = "supported" if margin >= Fraction(Decimal(claim["min"])) else "refuted"
    if expected != answer["verdict"]:
        errors.append("verdict contradicts exact margin")
    if not re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", answer["delta"]):
        return errors + ["invalid decimal margin"]
    shown = Fraction(Decimal(answer["delta"]))
    truncated = Fraction(int(margin * 10**12), 10**12)
    if shown not in (margin, truncated):
        errors.append("wrong percentage-point margin")
    if answer["exact"] is not (shown == margin):
        errors.append("wrong exactness flag")
    return errors


def audit(case):
    """Return a list of failed checks. Missing or malformed evidence fails closed."""
    try:
        return _check(case)
    except (KeyError, TypeError, ValueError, IndexError, AttributeError, OverflowError) as exc:
        return [f"missing or malformed field ({exc})"]


if __name__ == "__main__":
    cases = json.load(sys.stdin)
    failures, passed = {}, 0
    for case in cases:
        issues = audit(case)
        if issues:
            failures.setdefault(case["id"], []).extend(issues)
        else:
            passed += 1
    print(json.dumps({"count": len(cases), "passed": passed, "failures": failures}))
