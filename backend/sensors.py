from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import math
import time


@dataclass(frozen=True)
class SensorProfile:
    sensor_id: str
    label: str
    event_type: str
    unit: str
    base_value: float
    variation: float
    tags: tuple[str, ...]
    location: dict
    device: dict


SENSOR_PROFILES = [
    SensorProfile(
        sensor_id="sensor-live-01",
        label="Berlin stage temperature",
        event_type="temperature",
        unit="C",
        base_value=22.0,
        variation=2.5,
        tags=("indoor", "lab", "live-demo"),
        location={"site": "Berlin", "building": "Demo", "room": "Stage"},
        device={"vendor": "Demo Instruments", "model": "Live-1"},
    ),
    SensorProfile(
        sensor_id="sensor-manual-hamburg-01",
        label="Hamburg humidity bench",
        event_type="humidity",
        unit="%",
        base_value=54.0,
        variation=9.0,
        tags=("indoor", "humidity-zone", "manual"),
        location={"site": "Hamburg", "building": "B", "room": "Lab-1"},
        device={"vendor": "Sensirion", "model": "H-80"},
    ),
    SensorProfile(
        sensor_id="sensor-manual-munich-01",
        label="Munich pressure rack",
        event_type="pressure",
        unit="hPa",
        base_value=1012.0,
        variation=8.0,
        tags=("indoor", "manual", "calibration"),
        location={"site": "Munich", "building": "A", "room": "Storage"},
        device={"vendor": "Bosch", "model": "P-45"},
    ),
    SensorProfile(
        sensor_id="sensor-manual-cologne-01",
        label="Cologne vibration monitor",
        event_type="vibration",
        unit="mm/s",
        base_value=2.4,
        variation=1.8,
        tags=("indoor", "manual", "critical"),
        location={"site": "Cologne", "building": "C", "room": "Hall-1"},
        device={"vendor": "Honeywell", "model": "V-900"},
    ),
    SensorProfile(
        sensor_id="sensor-manual-leipzig-01",
        label="Leipzig power meter",
        event_type="power",
        unit="W",
        base_value=185.0,
        variation=24.0,
        tags=("indoor", "energy", "manual"),
        location={"site": "Leipzig", "building": "A", "room": "Roof"},
        device={"vendor": "Siemens", "model": "E-10"},
    ),
]


def list_sensor_profiles() -> list[dict]:
    return [profile_to_dict(profile) for profile in SENSOR_PROFILES]


def profile_to_dict(profile: SensorProfile) -> dict:
    profile_dict = asdict(profile)
    profile_dict["id"] = profile_dict.pop("sensor_id")
    profile_dict["type"] = profile_dict.pop("event_type")
    profile_dict["tags"] = list(profile.tags)
    return profile_dict


def find_sensor_profile(sensor_id: str) -> SensorProfile | None:
    return next((profile for profile in SENSOR_PROFILES if profile.sensor_id == sensor_id), None)


def generated_value(profile: SensorProfile, override_value=None) -> float:
    if override_value not in (None, ""):
        return round(float(override_value), 2)

    # Auto-generated values keep repeated clicks interesting without adding a separate simulation service.
    wave = math.sin(time.time() / 18 + len(profile.sensor_id))
    return round(profile.base_value + wave * profile.variation, 2)


def build_sensor_event(sensor_id: str, override_value=None) -> dict:
    profile = find_sensor_profile(sensor_id)

    if profile is None:
        raise KeyError(sensor_id)

    now = datetime.now(timezone.utc)
    timestamp_ms = int(now.timestamp() * 1000)
    value = generated_value(profile, override_value)
    tags = list(profile.tags)

    # The triggered document uses the same shape as seeded events so the browser page can display it immediately.
    event = {
        "_id": f"evt_manual_{profile.sensor_id}_{timestamp_ms}",
        "sensorId": profile.sensor_id,
        "timestamp": now,
        "type": profile.event_type,
        "value": value,
        "unit": profile.unit,
        "tags": tags,
        "location": profile.location,
        "device": profile.device,
        "metadata": {
            "triggeredFromUi": True,
            "triggerSource": "manual-sensor-page",
            "profileLabel": profile.label,
        },
    }

    if "critical" in tags:
        event["alert"] = {
            "level": "review",
            "acknowledged": False,
        }

    return event

