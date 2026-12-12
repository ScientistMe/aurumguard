"""Logging: console + file in logs/ con formato Output_AAAAMMDD_HHmmss.log."""
import logging
from datetime import datetime
from pathlib import Path

LOG_DIR = Path("logs")


def setup_logging() -> logging.Logger:
    LOG_DIR.mkdir(exist_ok=True)
    filename = LOG_DIR / f"Output_{datetime.now():%Y%m%d_%H%M%S}.log"

    fmt = "%(asctime)s | %(levelname)-7s | %(name)s | %(message)s"
    logging.basicConfig(
        level=logging.INFO,
        format=fmt,
        handlers=[
            logging.FileHandler(filename, encoding="utf-8"),
            logging.StreamHandler(),
        ],
    )
    return logging.getLogger("aurumguard")
