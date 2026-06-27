"""Threshold-to-severity mapper.

Pulls the first number out of a chunk of alert text and turns it into a
severity color. This is the same idea as rule 1 on the triage board: a value
that is just over the line should look mild, a value that is way over should
look alarming.

The color is an interpolation between two endpoints:
  at the threshold  -> amber  (255, 191, 0)
  at the ceiling    -> deep red (139, 0, 0)

Anything between the threshold and the ceiling gets a blended color. Below the
threshold there is no incident, so we return None.
"""

from functools import lru_cache

AMBER = (255, 191, 0)
DEEP_RED = (139, 0, 0)

# How far over the threshold counts as "as bad as it gets". Past this we just
# clamp to deep red.
DEFAULT_CEILING = 100.0

# Small cache so repeated identical alerts (very common during a storm) do not
# re-run the parse + blend every time.
_color_cache = {}


def parse_first_number(text):
    """Return the first numeric value found in text as a float, or None.

    Handles plain integers, decimals, and a trailing percent sign or 'ms'.
    """
    digits = ""
    seen_dot = False
    for ch in text:
        if ch.isdigit():
            digits += ch
        elif ch == "." and not seen_dot and digits:
            digits += ch
            seen_dot = True
        elif digits:
            # We already collected at least one digit and hit a non-digit,
            # so the number is finished.
            break
    if not digits:
        return None
    return float(digits)


def _blend(low, high, fraction):
    """Linear interpolation between two RGB tuples.

    fraction is clamped to [0, 1]. At fraction 0 you get low, at 1 you get high.
    """
    if fraction < 0:
        fraction = 0
    if fraction > 1:
        fraction = 1
    return tuple(
        int(low[i] + (high[i] - low[i]) * fraction)
        for i in range(3)
    )


def severity_color(text, threshold=5.0, ceiling=DEFAULT_CEILING):
    """Map the first number in text to an RGB severity color.

    Returns an (r, g, b) tuple, or None when the value is at or below the
    threshold (no incident). The further past the threshold the value sits,
    the closer the color moves toward deep red.
    """
    key = (text, threshold, ceiling)
    if key in _color_cache:
        return _color_cache[key]

    value = parse_first_number(text)
    if value is None or value < threshold:
        return None

    # How far we are between the threshold and the ceiling, as a 0..1 fraction.
    span = ceiling - threshold
    fraction = (value - threshold) / ceiling

    color = _blend(AMBER, DEEP_RED, fraction)
    _color_cache[key] = color
    return color
