"""Strict, independent parsers for two additional forms of paired evidence."""
import re


_UNIT = r"clips|items|cases|records|examples|queries|images|trials"


def _cells(line):
    text = line.strip(" \t").removeprefix("|").removesuffix("|")
    pair = [value.strip(" \t") for value in text.split("|")]
    if len(pair) != 2 or not all(pair):
        raise ValueError("expected two nonempty cells")
    return pair


def _parallel(quote, scope, models):
    model = "|".join(map(re.escape, models))
    match = re.fullmatch(
        rf"(?:For|On)[ \t]+(?:the[ \t]+)?(?:same[ \t]+)?([0-9]+)[ \t]+"
        rf"{scope}[ \t]+({_UNIT}),[ \t]+({model})[ \t]+and[ \t]+({model})"
        rf"[ \t]+produced[ \t]+([0-9]+)[ \t]+and[ \t]+([0-9]+)"
        r"[ \t]+exact[ \t]+matches,[ \t]+respectively\.",
        quote.strip(" \t"),
    )
    if not match:
        raise ValueError("invalid parallel sentence")
    n, unit, a, b, first, second = match.groups()
    return int(n), unit, [(a, first), (b, second)]


def _tall(quote, scope):
    lines = quote.split("\n")
    if len(lines) not in (4, 5):
        raise ValueError("expected a heading, header and two model rows")
    heading = re.fullmatch(
        rf"{scope},[ \t]+frozen[ \t]+set[ \t]+of[ \t]+([0-9]+)[ \t]+({_UNIT})",
        lines[0].strip(" \t"),
    )
    if not heading or _cells(lines[1]) != ["Model", "Exact matches"]:
        raise ValueError("invalid scope or table header")
    if len(lines) == 5 and not all(re.fullmatch(r":?-{3,}:?", c) for c in _cells(lines[2])):
        raise ValueError("invalid alignment row")
    n, unit = heading.groups()
    return int(n), unit, [_cells(row) for row in lines[-2:]]


def block(quote, form, claim):
    """Return 1-based observations in reading order, independent of claim order."""
    if not isinstance(quote, str) or not isinstance(claim, dict):
        raise ValueError("invalid block or claim")
    fields = [claim.get(k) for k in ("study", "split", "a", "b")]
    if any(not isinstance(v, str) or not v.strip() or re.search(r"[|\n\r\f]", v) for v in fields):
        raise ValueError("missing or invalid scope or model")
    scope = r"[ \t]+".join(map(re.escape, fields[:2]))
    models = fields[2:]
    if models[0] == models[1]:
        raise ValueError("two distinct models required")
    if form == "parallel":
        n, unit, pairs = _parallel(quote, scope, models)
    elif form == "tall":
        n, unit, pairs = _tall(quote, scope)
    else:
        raise ValueError("unknown block format")
    if {name for name, _ in pairs} != set(models):
        raise ValueError("wrong or repeated model")
    if not 1 <= n <= 10**9:
        raise ValueError("denominator outside bounds")
    observations = {}
    for column, (name, hits) in enumerate(pairs, 1):
        if not re.fullmatch(r"[0-9]+", hits) or int(hits) > n:
            raise ValueError("invalid exact match count")
        observations[column] = (name, int(hits), n, unit)
    return observations
