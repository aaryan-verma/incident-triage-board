# Code Review: Threshold-to-Severity Mapper (`severity.py`)

This code review is for the threshold-to-severity mapping module. After analyzing the code and its tests, we have identified several bugs (mathematical, logical, testing, and memory usage) that must be resolved before this PR is merged. We recommend **blocking the merge** until these items are addressed.

---

## Summary of Findings

### 1. Mathematical Division Bug (Unused `span`)
* **Location:** `severity_color` (Lines 83–84)
* **Problem:** The variable `span = ceiling - threshold` is calculated but never used. Instead, `fraction` is computed as `(value - threshold) / ceiling`.
* **Impact:** 
  - At the ceiling limit (e.g., `value = 100.0`, `threshold = 5.0`), the fraction evaluates to `(100.0 - 5.0) / 100.0 = 0.95`. This means the color will never actually reach `DEEP_RED` (`fraction = 1.0`) at the ceiling threshold.
  - If the threshold is large relative to the ceiling, the blending will be heavily skewed.
* **Fix:** Change the line to `fraction = (value - threshold) / span`. Additionally, add a guard clause to prevent division by zero in case `span == 0` (i.e., `ceiling == threshold`).

### 2. Boundary Logic Bug (At or Below Threshold)
* **Location:** `severity_color` (Line 79)
* **Problem:** The condition `value < threshold` is used instead of `value <= threshold`.
* **Impact:** 
  - The docstring states: *"Returns an (r, g, b) tuple, or None when the value is at or below the threshold (no incident)."*
  - If the parsed value is exactly equal to the threshold (e.g., `5.0` with `threshold = 5.0`), the code will not return `None`. Instead, it will evaluate it as an incident and return the `AMBER` color.
* **Fix:** Change the condition to `if value is None or value <= threshold:`.

### 3. Masked/Useless Unit Test
* **Location:** `test_severity.py` -> `test_just_over_threshold_is_amber_ish` (Lines 30–36)
* **Problem:** The test uses `"error rate 5%"` as an alert with `threshold=5.0`. As described in the boundary bug, a value of `5.0` is exactly *at* the threshold, so it should return `None`. 
  - The test developer added a comment: `# 5 is not over 5, so this comes back None and we skip the check` and wrapped the assertion in a conditional block `if color is not None:`.
  - Because of the boundary bug, `color` was actually *not* `None`, so the assertion `assert color[0] > 200` executed and passed.
  - If the boundary bug were fixed, the test would simply skip the assertion entirely, making the test useless.
* **Fix:** The test should verify a value *strictly above* the threshold (e.g., `"error rate 5.1%"`) and assert that it returns a valid color close to amber. Additionally, we should add an explicit test asserting that exactly matching the threshold returns `None`.

### 4. Memory Leak in Cache
* **Location:** `_color_cache` (Lines 27, 75, 87)
* **Problem:** `_color_cache` is a standard, unbounded global dictionary. Since raw alert text often contains highly dynamic content (timestamps, user IDs, sequence numbers, request paths), caching on the raw alert string will cause the cache to grow indefinitely over the lifecycle of the service.
* **Fix:** Use Python's built-in `functools.lru_cache` on the `severity_color` function directly, or use an LRU cache wrapper with a sensible limit (e.g., `maxsize=1024`) to prevent unbounded memory growth. Note that `lru_cache` is imported on line 16 but never used in the original code!

### 5. Brittle Number Parser
* **Location:** `parse_first_number` (Lines 30–49)
* **Problem:** The custom parsing algorithm loops through the string character by character and breaks as soon as it hits a non-digit after starting collection.
  - It does not handle negative numbers (e.g., `"-5"`).
  - It does not handle decimals without a leading digit (e.g., `".5"`).
  - It handles strings like `"user-123-latency-900ms"` incorrectly. It will parse `123` and stop, ignoring the actual latency metric `900`.
* **Fix:** Use regular expressions (e.g., `re.search(r'-?\d+(?:\.\d+)?', text)`) or context-aware parsing to locate numbers adjacent to units like `%` or `ms`.

---

## Suggested Code Modifications

### Proposed Refactored `severity.py`

Here is how the module should be refactored to resolve all of these issues:

```python
"""Threshold-to-severity mapper.

Pulls the first number out of a chunk of alert text and turns it into a
severity color. This is the same idea as rule 1 on the triage board: a value
that is just over the line should look mild, a value that is way over should
look alarming.
"""

from functools import lru_cache
import re

AMBER = (255, 191, 0)
DEEP_RED = (139, 0, 0)

DEFAULT_CEILING = 100.0


def parse_first_number(text):
    """Return the first numeric value found in text as a float, or None.

    Supports negative numbers, plain integers, decimals, and trailing percentages.
    """
    if not text:
        return None
    
    # Matches integers and decimals, optionally prefixed with a negative sign
    match = re.search(r'-?\d+(?:\.\d+)?', text)
    if not match:
        return None
    return float(match.group(0))


def _blend(low, high, fraction):
    """Linear interpolation between two RGB tuples.

    fraction is clamped to [0, 1]. At fraction 0 you get low, at 1 you get high.
    """
    fraction = max(0.0, min(1.0, fraction))
    return tuple(
        int(low[i] + (high[i] - low[i]) * fraction)
        for i in range(3)
    )


# Restrict cache to 1024 items to prevent memory exhaustion
@lru_cache(maxsize=1024)
def severity_color(text, threshold=5.0, ceiling=DEFAULT_CEILING):
    """Map the first number in text to an RGB severity color.

    Returns an (r, g, b) tuple, or None when the value is at or below the
    threshold (no incident). The further past the threshold the value sits,
    the closer the color moves toward deep red.
    """
    value = parse_first_number(text)
    if value is None or value <= threshold:
        return None

    span = ceiling - threshold
    if span <= 0:
        # Avoid division by zero: if value > threshold and ceiling == threshold,
        # it is immediately as bad as it gets.
        return DEEP_RED

    fraction = (value - threshold) / span
    return _blend(AMBER, DEEP_RED, fraction)
```

### Proposed Refactored `test_severity.py`

```python
"""Tests for the severity mapper."""

from severity import parse_first_number, severity_color, AMBER, DEEP_RED


def test_parses_a_plain_number():
    assert parse_first_number("error rate 42 percent") == 42.0


def test_parses_a_decimal():
    assert parse_first_number("latency was 12.5 over budget") == 12.5


def test_no_number_returns_none():
    assert parse_first_number("everything is fine") is None


def test_below_threshold_is_none():
    assert severity_color("error rate 3%", threshold=5.0) is None


def test_at_threshold_is_none():
    # Value equal to threshold should return None (at or below)
    assert severity_color("error rate 5%", threshold=5.0) is None


def test_over_threshold_returns_a_color():
    color = severity_color("error rate 40%", threshold=5.0)
    assert color is not None
    assert len(color) == 3
    for channel in color:
        assert 0 <= channel <= 255


def test_just_over_threshold_is_amber_ish():
    # Right above the threshold the color should be close to amber
    color = severity_color("error rate 5.1%", threshold=5.0)
    assert color is not None
    assert color[0] > 200
    assert color[1] > 180  # Keep the green channel high for amber


def test_at_or_above_ceiling_is_deep_red():
    # Value at ceiling should be exactly deep red
    color = severity_color("error rate 100%", threshold=5.0, ceiling=100.0)
    assert color == DEEP_RED
```
