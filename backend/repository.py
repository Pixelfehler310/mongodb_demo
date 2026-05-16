from pymongo import ASCENDING, DESCENDING, ReturnDocument

from backend.database import MongoDatabase
from backend.interfaces import SensorEventStore


class SensorEventRepository(SensorEventStore):
    def __init__(self, database: MongoDatabase):
        self.database = database

    @property
    def collection(self):
        return self.database.collection

    def count(self, query: dict | None = None) -> int:
        return self.collection.count_documents(query or {})

    def distinct_values(self, field: str) -> list:
        return sorted(self.collection.distinct(field))

    def time_range(self) -> dict | None:
        # This tiny aggregation is useful for the filter UI and also serves as a first aggregation example.
        result = list(
            self.collection.aggregate(
                [
                    {
                        "$group": {
                            "_id": None,
                            "from": {"$min": "$timestamp"},
                            "to": {"$max": "$timestamp"},
                        }
                    }
                ]
            )
        )
        return result[0] if result else None

    def read_query(self, query: dict, limit: int | None = None) -> list[dict]:
        # Typical read path for the showcase: find -> sort newest first -> limit for a compact result list.
        cursor = self.collection.find(query).sort("timestamp", DESCENDING)

        if limit is not None:
            cursor = cursor.limit(limit)

        return list(cursor)

    def read_single_item(self, item_id: str) -> dict | None:
        return self.collection.find_one({"_id": item_id})

    def add_single_item(self, item: dict) -> dict:
        # Inserts are deliberately explicit so the write path can be shown next to the created document.
        self.collection.insert_one(item)
        return item

    def edit_single_item(self, item_id: str, changes: dict) -> dict | None:
        # A focused single-document update keeps the CRUD interface explicit and easy to reuse elsewhere.
        return self.collection.find_one_and_update(
            {"_id": item_id},
            {"$set": changes},
            return_document=ReturnDocument.AFTER,
        )

    def find_event(self, event_id: str) -> dict | None:
        return self.collection.find_one({"_id": event_id})

    def list_events(self, query: dict, limit: int) -> list:
        return self.read_query(query, limit)

    def aggregate(self, pipeline: list) -> list:
        # Keeping aggregation execution in the repository makes the pipeline builder easy to discuss separately.
        return list(self.collection.aggregate(pipeline))

    def insert_event(self, event: dict) -> None:
        self.add_single_item(event)

    def replace_all(self, items: list[dict]) -> None:
        self.collection.delete_many({})
        if items:
            self.collection.insert_many(items, ordered=True)

    def ensure_indexes(self) -> None:
        # These indexes match the fields used most often in filters and sorting during the demo.
        self.collection.create_index([("timestamp", DESCENDING)], name="timestamp_desc")
        self.collection.create_index([("sensorId", ASCENDING)], name="sensor_id")
        self.collection.create_index([("type", ASCENDING)], name="type")
        self.collection.create_index([("tags", ASCENDING)], name="tags")
        self.collection.create_index([("location.site", ASCENDING)], name="location_site")
        self.collection.create_index([("value", ASCENDING)], name="value")
