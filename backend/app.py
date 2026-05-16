import atexit

from flask import Flask, abort, jsonify, request, send_from_directory
from pymongo.errors import PyMongoError

from backend.database import MongoDatabase
from backend.mongo_format import (
    build_aggregation_code,
    build_aggregation_display,
    build_find_code,
    build_find_display,
    build_find_one_code,
    build_find_one_display,
    build_insert_code,
    build_insert_display,
    build_update_code,
    build_update_display,
)
from backend.query_logic import AGGREGATION_LABELS, build_aggregation, build_event_query, parse_limit
from backend.repository import SensorEventRepository
from backend.sensors import build_sensor_event, list_sensor_profiles
from backend.serialization import to_jsonable
from backend.settings import load_settings


def create_app() -> Flask:
    settings = load_settings()
    app = Flask(__name__, static_folder=str(settings.public_dir), static_url_path="")
    database = MongoDatabase(settings)
    repository = SensorEventRepository(database)
    atexit.register(database.close)

    def respond(payload, status_code: int = 200):
        # Convert datetimes and other MongoDB-specific values into browser-friendly JSON.
        return jsonify(to_jsonable(payload)), status_code

    def extract_single_item_changes(payload: dict) -> dict:
        # The edit interface stays intentionally narrow: enough for a CRUD example, not a generic admin UI.
        allowed_fields = {
            "type",
            "value",
            "unit",
            "tags",
            "location",
            "device",
            "metadata",
            "alert",
        }
        changes = {key: value for key, value in payload.items() if key in allowed_fields}

        if not changes:
            abort(400, description="No editable fields were provided")

        return changes

    @app.get("/")
    def index():
        return send_from_directory(settings.public_dir, "index.html")

    @app.get("/sensors")
    def sensors_page():
        return send_from_directory(settings.public_dir, "sensors.html")

    @app.get("/api/health")
    def health():
        return respond(
            {
                "ok": True,
                "database": settings.db_name,
                "collection": settings.collection_name,
                "documents": repository.count(),
                "backend": "python-pymongo",
            }
        )

    @app.get("/api/facets")
    def facets():
        # Facets keep the filter UI data-driven, so the page always reflects the live collection contents.
        return respond(
            {
                "sensorIds": repository.distinct_values("sensorId"),
                "types": repository.distinct_values("type"),
                "tags": repository.distinct_values("tags"),
                "sites": repository.distinct_values("location.site"),
                "timeRange": repository.time_range(),
                "aggregations": AGGREGATION_LABELS,
            }
        )

    @app.get("/api/events")
    def events():
        params = request.args.to_dict()
        limit = parse_limit(params.get("limit"))
        # The UI only sends simple filter values. We translate them once into a real MongoDB query document.
        query = build_event_query(params)
        return respond(
            {
                "events": repository.read_query(query, limit),
                "total": repository.count(query),
                "limit": limit,
                "queryText": build_find_display(query, limit, settings.collection_name),
                "codeText": build_find_code(query, limit),
            }
        )

    @app.get("/api/events/<event_id>")
    def event_detail(event_id: str):
        event = repository.read_single_item(event_id)

        if event is None:
            abort(404, description="Event not found")

        return respond(
            {
                "event": event,
                "queryText": build_find_one_display(event_id, settings.collection_name),
                "codeText": build_find_one_code(event_id),
            }
        )

    @app.patch("/api/events/<event_id>")
    def update_event(event_id: str):
        payload = request.get_json(silent=True) or {}
        changes = extract_single_item_changes(payload)
        updated_event = repository.edit_single_item(event_id, changes)

        if updated_event is None:
            abort(404, description="Event not found")

        return respond(
            {
                "event": updated_event,
                "queryText": build_update_display(event_id, changes, settings.collection_name),
                "codeText": build_update_code(event_id, changes),
            }
        )

    @app.get("/api/aggregation")
    def aggregation():
        params = request.args.to_dict()
        requested_kind = params.get("kind")
        kind = requested_kind if requested_kind in AGGREGATION_LABELS else "avgByType"
        query = build_event_query(params)
        # Reusing the same match query for list and aggregation makes the relationship easy to explain live.
        pipeline = build_aggregation(kind, query)
        return respond(
            {
                "kind": kind,
                "label": AGGREGATION_LABELS[kind],
                "results": repository.aggregate(pipeline),
                "queryText": build_aggregation_display(pipeline, settings.collection_name),
                "codeText": build_aggregation_code(pipeline),
            }
        )

    @app.get("/api/sensors")
    def sensors():
        return respond({"sensors": list_sensor_profiles()})

    @app.post("/api/sensors/<sensor_id>/trigger")
    def trigger_sensor(sensor_id: str):
        payload = request.get_json(silent=True) or {}

        try:
            event = build_sensor_event(sensor_id, payload.get("value"))
        except KeyError:
            abort(404, description="Sensor profile not found")
        except ValueError:
            abort(400, description="Value must be numeric")

        # The manual trigger page demonstrates a write flow: profile -> document -> insertOne/insert_one.
        repository.add_single_item(event)
        return respond(
            {
                "event": event,
                "queryText": build_insert_display(event, settings.collection_name),
                "codeText": build_insert_code(event),
            },
            201,
        )

    @app.post("/api/events/sample")
    def sample_event():
        event = build_sensor_event("sensor-live-01")
        repository.add_single_item(event)
        return respond({"event": event}, 201)

    @app.errorhandler(404)
    def not_found(error):
        return respond({"message": error.description or "Not found"}, 404)

    @app.errorhandler(400)
    def bad_request(error):
        return respond({"message": error.description or "Bad request"}, 400)

    @app.errorhandler(PyMongoError)
    def mongo_error(error):
        return respond(
            {
                "message": "The demo API could not complete the MongoDB request.",
                "detail": str(error),
            },
            500,
        )

    @app.errorhandler(Exception)
    def unexpected_error(error):
        return respond(
            {
                "message": "The demo API could not complete the request.",
                "detail": str(error),
            },
            500,
        )

    return app


if __name__ == "__main__":
    current_settings = load_settings()
    create_app().run(host="127.0.0.1", port=current_settings.port)
