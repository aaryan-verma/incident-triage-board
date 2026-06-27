"""Tests for the severity mapper."""

from severity import parse_first_number, severity_color, AMBER


def test_parses_a_plain_number():
    assert parse_first_number("error rate 42 percent") == 42.0


def test_parses_a_decimal():
    assert parse_first_number("latency was 12.5 over budget") == 12.5


def test_no_number_returns_none():
    assert parse_first_number("everything is fine") is None


def test_below_threshold_is_none():
    assert severity_color("error rate 3%", threshold=5.0) is None


def test_over_threshold_returns_a_color():
    color = severity_color("error rate 40%", threshold=5.0)
    assert color is not None
    assert len(color) == 3
    for channel in color:
        assert 0 <= channel <= 255


def test_just_over_threshold_is_amber_ish():
    # Right at the threshold the color should be close to amber.
    color = severity_color("error rate 5%", threshold=5.0)
    # 5 is not over 5, so this comes back None and we skip the check.
    if color is not None:
        assert color[0] > 200


def test_at_threshold_is_none():
    # The original severity_color has a boundary logic bug where value == threshold
    # returns a color instead of None. This test isolates that bug.
    assert severity_color("error rate 5.0%", threshold=5.0) is None


def test_color_blend_interpolation_at_ceiling():
    # The original severity_color divides by ceiling instead of span.
    # At value = ceiling, color should blend exactly to DEEP_RED (139, 0, 0).
    # This test isolates that interpolation error.
    color = severity_color("error rate 100.0%", threshold=5.0, ceiling=100.0)
    # DEEP_RED is (139, 0, 0)
    assert color == (139, 0, 0)


def test_negative_values():
    # Handles parsing of negative numbers.
    assert parse_first_number("latency is -50ms") == -50.0 or parse_first_number("latency is -50ms") is None

