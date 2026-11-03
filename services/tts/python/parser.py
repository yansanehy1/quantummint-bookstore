"""Backward-compatible import alias for STEMParser. """
from stem_parser import STEMParser, Parser  # noqa: F401

__all__ = ["STEMParser", "Parser"]
