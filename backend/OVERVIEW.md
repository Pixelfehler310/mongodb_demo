# Backend Overview

This backend is intentionally small so it can be explained during a live MongoDB showcase.

## Goal

The backend has two jobs:

1. translate simple UI actions into real MongoDB operations,
2. return enough context so the frontend can show the document, the MongoDB query, and the matching PyMongo code side by side.

It now also exposes a small CRUD-style database service interface so other backend code can depend on a stable application-facing API instead of calling PyMongo directly.

## Request Flow

The main read flow is:

```text
Browser request
-> Flask route in app.py
-> query builder in query_logic.py
-> repository call in repository.py
-> PyMongo / MongoDB
-> JSON serialization in serialization.py
-> browser UI
```

The manual sensor flow is:

```text
Manual trigger page
-> Flask route in app.py
-> sensor profile + event generation in sensors.py
-> insert_one via repository.py
-> inserted document shown in the UI
```

## File Responsibilities

### app.py

- Defines the Flask routes.
- Wires HTTP requests to query builders and repository methods.
- Keeps route handlers small so the request flow is easy to present.

### database.py

- Owns the MongoDB client and selected collection.
- Lazily creates the `MongoClient` on first use.
- Keeps connection details out of route handlers.

### repository.py

- Contains the actual PyMongo calls such as `find`, `find_one`, `aggregate`, `insert_one`, and `find_one_and_update`.
- Implements the CRUD-style store interface used by the rest of the backend.
- Good file to show when explaining where database work really happens.

### interfaces.py

- Defines the application-facing CRUD contract for sensor events.
- Separates "what other code needs" from "how MongoDB is accessed".
- Useful if you later want a fake, test, or alternative implementation.

### query_logic.py

- Converts frontend filter values into MongoDB query documents.
- Builds aggregation pipelines for the demo charts.
- Useful for showing how simple UI controls map to `$match`, `$or`, `$gte`, `$lte`, and `$group`.

### mongo_format.py

- Formats the active query/pipeline as Mongo shell syntax.
- Formats the same operation as PyMongo code.
- Exists only for teaching value, not because the backend needs it to talk to MongoDB.

### sensors.py

- Defines a handful of manual demo sensor profiles.
- Generates new event documents when a sensor is triggered.
- Demonstrates the write path in a controlled and presentation-friendly way.

### serialization.py

- Converts Python and MongoDB values like `datetime` into JSON-safe values.
- Ensures the frontend receives clean ISO timestamps.

### settings.py

- Loads `.env` values and exposes application settings in one place.

## Main MongoDB Concepts Demonstrated

### Document reads

- `find(...)`
- `find_one(...)`
- sorting by `timestamp`
- limiting result sets for a compact UI

### Single-document CRUD service methods

- `read_single_item(...)`
- `read_query(...)`
- `add_single_item(...)`
- `edit_single_item(...)`

### Filters

- equality filters like `sensorId`, `type`, and `location.site`
- array membership via `tags`
- date range filters via `$gte` and `$lte`
- numeric range filters on `value`
- simple regex-based search with `$or`

### Aggregation

- `$match`
- `$group`
- `$sum`
- `$avg`
- `$dateToString`
- `$sort`

### Writes

- `insert_one(...)` for sample and manually triggered sensor events
- `find_one_and_update(...)` for single-item edits

## Good Files To Show In A Demo

If you only want to show a few backend files live, these give the clearest picture:

1. `backend/app.py`
2. `backend/query_logic.py`
3. `backend/interfaces.py`
4. `backend/repository.py`
5. `backend/sensors.py`

That sequence shows the full path from HTTP request to MongoDB query to returned document.
