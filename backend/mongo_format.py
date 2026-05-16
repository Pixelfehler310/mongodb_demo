from datetime import datetime, timezone
import json
import re


IDENTIFIER = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*$")


def format_datetime(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)

    return value.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def format_key(key: str) -> str:
    return key if IDENTIFIER.match(key) else json.dumps(key)


def format_mongo_value(value, indent_level: int = 0) -> str:
    # The formatter intentionally emits Mongo shell-like output so the query panel resembles real examples.
    if isinstance(value, datetime):
        return f'ISODate("{format_datetime(value)}")'

    if isinstance(value, list):
        if not value:
            return "[]"

        child_indent = "  " * (indent_level + 1)
        current_indent = "  " * indent_level
        values = [f"{child_indent}{format_mongo_value(item, indent_level + 1)}" for item in value]
        return "[\n" + ",\n".join(values) + f"\n{current_indent}]"

    if isinstance(value, dict):
        return format_mongo_object(value, indent_level)

    if value is True:
        return "true"

    if value is False:
        return "false"

    if value is None:
        return "null"

    return json.dumps(value)


def format_mongo_object(value: dict, indent_level: int = 0) -> str:
    if not value:
        return "{}"

    current_indent = "  " * indent_level
    child_indent = "  " * (indent_level + 1)
    entries = [
        f"{child_indent}{format_key(key)}: {format_mongo_value(item, indent_level + 1)}"
        for key, item in value.items()
    ]
    return "{\n" + ",\n".join(entries) + f"\n{current_indent}}}"


def format_python_value(value, indent_level: int = 0) -> str:
    # The Python formatter mirrors the same operation in PyMongo so query and code panels stay in sync.
    if isinstance(value, datetime):
        return f'datetime.fromisoformat("{format_datetime(value).replace("Z", "+00:00")}")'

    if isinstance(value, list):
        if not value:
            return "[]"

        child_indent = "    " * (indent_level + 1)
        current_indent = "    " * indent_level
        values = [f"{child_indent}{format_python_value(item, indent_level + 1)}" for item in value]
        return "[\n" + ",\n".join(values) + f"\n{current_indent}]"

    if isinstance(value, dict):
        return format_python_object(value, indent_level)

    return repr(value)


def format_python_object(value: dict, indent_level: int = 0) -> str:
    if not value:
        return "{}"

    current_indent = "    " * indent_level
    child_indent = "    " * (indent_level + 1)
    entries = [
        f"{child_indent}{key!r}: {format_python_value(item, indent_level + 1)}"
        for key, item in value.items()
    ]
    return "{\n" + ",\n".join(entries) + f"\n{current_indent}}}"


def build_find_display(query: dict, limit: int, collection_name: str) -> str:
    return f"db.{collection_name}.find({format_mongo_object(query)})\n  .sort({{ timestamp: -1 }})\n  .limit({limit})"


def build_find_code(query: dict, limit: int) -> str:
    return (
        "from datetime import datetime\n"
        "from pymongo import DESCENDING\n\n"
        "events = list(\n"
        f"    collection.find({format_python_object(query, 1)})\n"
        "    .sort(\"timestamp\", DESCENDING)\n"
        f"    .limit({limit})\n"
        ")"
    )


def build_find_one_display(event_id: str, collection_name: str) -> str:
    return f"db.{collection_name}.findOne({format_mongo_object({'_id': event_id})})"


def build_find_one_code(event_id: str) -> str:
    return f"event = collection.find_one({format_python_object({'_id': event_id})})"


def build_aggregation_display(pipeline: list, collection_name: str) -> str:
    return f"db.{collection_name}.aggregate({format_mongo_value(pipeline)})"


def build_aggregation_code(pipeline: list) -> str:
    return (
        "from datetime import datetime\n\n"
        "result = list(\n"
        f"    collection.aggregate({format_python_value(pipeline, 1)})\n"
        ")"
    )


def build_insert_display(event: dict, collection_name: str) -> str:
    return f"db.{collection_name}.insertOne({format_mongo_object(event)})"


def build_insert_code(event: dict) -> str:
    return (
        "from datetime import datetime\n\n"
        "result = collection.insert_one(\n"
        f"    {format_python_object(event, 1)}\n"
        ")"
    )


def build_update_display(event_id: str, changes: dict, collection_name: str) -> str:
    return (
        f"db.{collection_name}.updateOne("
        f"{format_mongo_object({'_id': event_id})}, "
        f"{format_mongo_object({'$set': changes})}"
        ")"
    )


def build_update_code(event_id: str, changes: dict) -> str:
    return (
        "result = collection.update_one(\n"
        f"    {format_python_object({'_id': event_id}, 1)},\n"
        f"    {format_python_object({'$set': changes}, 1)}\n"
        ")"
    )
