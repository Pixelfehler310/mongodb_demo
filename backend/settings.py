from dataclasses import dataclass
from pathlib import Path
import os

from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env")


def read_int(name: str, default: int) -> int:
    raw_value = os.getenv(name)

    if not raw_value:
        return default

    try:
        return int(raw_value)
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    port: int
    mongo_uri: str
    db_name: str
    collection_name: str
    public_dir: Path


def load_settings() -> Settings:
    return Settings(
        port=read_int("PORT", 3000),
        mongo_uri=os.getenv("MONGO_URI", "mongodb://localhost:27017"),
        db_name=os.getenv("MONGO_DB", "sensor_demo"),
        collection_name=os.getenv("MONGO_COLLECTION", "sensor_events"),
        public_dir=BASE_DIR / "public",
    )
