from datetime import datetime
from typing import Mapping


DEFAULT_LIMIT = 25
MAX_LIMIT = 50

AGGREGATION_LABELS = {
    "avgByType": "Average value per type",
    "eventsBySite": "Events per site",
    "eventsPerDay": "Events per day",
    "avgBySensor": "Average value per sensor",
}


def parse_limit(raw_limit: str | None) -> int:
    if not raw_limit:
        return DEFAULT_LIMIT

    try:
        parsed_limit = int(raw_limit)
    except ValueError:
        return DEFAULT_LIMIT

    return min(max(parsed_limit, 1), MAX_LIMIT)


def parse_date(raw_date: str | None):
    if not raw_date:
        return None

    try:
        return datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
    except ValueError:
        return None


def parse_number(raw_number: str | None):
    if raw_number in (None, ""):
        return None

    try:
        return float(raw_number)
    except ValueError:
        return None


def build_event_query(params: Mapping[str, str]) -> dict:
    # The UI stays simple and this function is the single place that maps UI filters to MongoDB syntax.
    query = {}

    if params.get("sensorId"):
        query["sensorId"] = params["sensorId"]

    if params.get("type"):
        query["type"] = params["type"]

    if params.get("tag"):
        query["tags"] = params["tag"]

    if params.get("site"):
        query["location.site"] = params["site"]

    timestamp_query = {}
    from_date = parse_date(params.get("from"))
    to_date = parse_date(params.get("to"))

    if from_date:
        timestamp_query["$gte"] = from_date

    if to_date:
        timestamp_query["$lte"] = to_date

    if timestamp_query:
        query["timestamp"] = timestamp_query

    value_query = {}
    min_value = parse_number(params.get("minValue"))
    max_value = parse_number(params.get("maxValue"))

    if min_value is not None:
        value_query["$gte"] = min_value

    if max_value is not None:
        value_query["$lte"] = max_value

    if value_query:
        query["value"] = value_query

    if params.get("search"):
        # A small $or keeps text search explainable without turning the demo into a generic query builder.
        query["$or"] = [
            {"sensorId": {"$regex": params["search"], "$options": "i"}},
            {"type": {"$regex": params["search"], "$options": "i"}},
            {"tags": {"$regex": params["search"], "$options": "i"}},
            {"location.site": {"$regex": params["search"], "$options": "i"}},
            {"device.vendor": {"$regex": params["search"], "$options": "i"}},
        ]

    return query


def build_aggregation(kind: str, match_query: dict) -> list:
    # Each pipeline starts with $match so the audience can see that aggregations can reuse the active filters.
    if kind == "eventsBySite":
        return [
            {"$match": match_query},
            {"$group": {"_id": "$location.site", "events": {"$sum": 1}}},
            {"$sort": {"events": -1, "_id": 1}},
        ]

    if kind == "eventsPerDay":
        return [
            {"$match": match_query},
            {
                "$group": {
                    "_id": {"$dateToString": {"date": "$timestamp", "format": "%Y-%m-%d"}},
                    "events": {"$sum": 1},
                }
            },
            {"$sort": {"_id": 1}},
        ]

    if kind == "avgBySensor":
        return [
            {"$match": match_query},
            {
                "$group": {
                    "_id": "$sensorId",
                    "averageValue": {"$avg": "$value"},
                    "events": {"$sum": 1},
                }
            },
            {"$sort": {"averageValue": -1}},
            {"$limit": 10},
        ]

    return [
        {"$match": match_query},
        {
            "$group": {
                "_id": "$type",
                "averageValue": {"$avg": "$value"},
                "events": {"$sum": 1},
            }
        },
        {"$sort": {"_id": 1}},
    ]
