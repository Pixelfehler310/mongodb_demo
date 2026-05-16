from datetime import datetime, timezone, timedelta
from pathlib import Path
import math
import sys


ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT_DIR))

from backend.database import MongoDatabase
from backend.repository import SensorEventRepository
from backend.settings import load_settings


SITES = ["Berlin", "Hamburg", "Munich", "Cologne", "Leipzig"]
BUILDINGS = ["A", "B", "C"]
ROOMS = ["Lab-1", "Lab-2", "Hall-1", "Storage", "Roof"]
VENDORS = ["Bosch", "Siemens", "Sensirion", "Honeywell"]
MODELS = ["T-200", "H-80", "P-45", "V-900", "E-10"]
EVENT_TYPES = ["temperature", "humidity", "pressure", "vibration", "power"]


def slug(value: str) -> str:
    return value.lower().replace(" ", "-")


def unit_for_type(event_type: str) -> str:
    return {
        "temperature": "C",
        "humidity": "%",
        "pressure": "hPa",
        "vibration": "mm/s",
        "power": "W",
    }[event_type]


def value_for_type(event_type: str, event_index: int, sensor_index: int) -> float:
    wave = math.sin((event_index + sensor_index) / 8)
    offset = (sensor_index % 7) * 0.37

    if event_type == "humidity":
        return round(46 + wave * 14 + offset, 2)

    if event_type == "pressure":
        return round(1008 + wave * 12 + offset, 2)

    if event_type == "vibration":
        return round(2.1 + abs(wave) * 3 + offset / 3, 2)

    if event_type == "power":
        return round(180 + wave * 35 + sensor_index * 1.2, 2)

    return round(20 + wave * 6 + offset, 2)


def build_sensors() -> list[dict]:
    sensors = []

    for index in range(30):
        site = SITES[index % len(SITES)]
        building = BUILDINGS[index % len(BUILDINGS)]
        room = ROOMS[(index + index // len(SITES)) % len(ROOMS)]
        sensors.append(
            {
                "sensorId": f"sensor-{slug(site)}-{index + 1:02d}",
                "site": site,
                "building": building,
                "room": room,
                "vendor": VENDORS[index % len(VENDORS)],
                "model": MODELS[index % len(MODELS)],
                "indoor": room != "Roof",
            }
        )

    return sensors


def build_tags(sensor: dict, event_type: str, event_index: int) -> list[str]:
    tags = {"indoor" if sensor["indoor"] else "outdoor"}

    if sensor["room"].startswith("Lab"):
        tags.add("lab")

    if event_type == "power":
        tags.add("energy")

    if event_type == "humidity":
        tags.add("humidity-zone")

    if event_index % 11 == 0:
        tags.add("critical")

    if event_index % 17 == 0:
        tags.add("calibration")

    if event_index % 19 == 0:
        tags.add("mobile")

    return sorted(tags)


def build_events() -> list[dict]:
    sensors = build_sensors()
    base_time = datetime(2026, 5, 16, 10, 15, tzinfo=timezone.utc)
    events = []

    for event_index in range(600):
        sensor = sensors[event_index % len(sensors)]
        sensor_index = sensors.index(sensor)
        event_type = EVENT_TYPES[(event_index + sensor_index) % len(EVENT_TYPES)]
        value = value_for_type(event_type, event_index, sensor_index)
        tags = build_tags(sensor, event_type, event_index)
        event = {
            "_id": f"evt_{1001 + event_index}",
            "sensorId": sensor["sensorId"],
            "timestamp": base_time - timedelta(minutes=17 * event_index),
            "type": event_type,
            "value": value,
            "unit": unit_for_type(event_type),
            "tags": tags,
            "location": {
                "site": sensor["site"],
                "building": sensor["building"],
                "room": sensor["room"],
            },
            "device": {
                "vendor": sensor["vendor"],
                "model": sensor["model"],
            },
            "metadata": {
                "firmware": f"v{1 + sensor_index % 3}.{sensor_index % 10}",
                "batteryPercent": 55 + ((event_index + sensor_index) % 45),
            },
        }

        if "critical" in tags:
            event["alert"] = {
                "level": "high" if value > 100 else "review",
                "acknowledged": event_index % 3 == 0,
            }

        events.append(event)

    return events


def main() -> None:
    settings = load_settings()
    database = MongoDatabase(settings)
    repository = SensorEventRepository(database)

    try:
        events = build_events()
        repository.replace_all(events)
        repository.ensure_indexes()
        print(f"Seeded {len(events)} events into {settings.db_name}.{settings.collection_name}")
    finally:
        database.close()


if __name__ == "__main__":
    main()
