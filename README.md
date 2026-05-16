# MongoDB Sensor Events Demo

A small, presentation-friendly MongoDB demo that shows how UI filters map to MongoDB documents, queries, PyMongo application code, aggregation pipelines, and live sensor inserts.

## Quick Start

1. Install Python dependencies:

   ```powershell
   python -m pip install -r requirements.txt
   ```

2. Start MongoDB with Docker:

   ```powershell
   npm run mongo
   ```

   You can also run `docker compose up -d mongodb` directly.

3. Seed deterministic demo data with PyMongo:

   ```powershell
   npm run seed
   ```

4. Start the web app:

   ```powershell
   npm start
   ```

5. Open `http://localhost:3000`.

If port `3000` is already in use on Windows PowerShell, start the app on another port:

```powershell
$env:PORT=3001; npm start
```

The npm scripts are only small command shortcuts. The backend itself is Python and can also be run directly:

```powershell
python -m backend.app
```

## Demo Flow

- Browse the latest sensor event documents sorted by timestamp.
- Filter by `sensorId`, `type`, time range, tag, nested `location.site`, numeric value range, or text search.
- Select one event to inspect the full stored document.
- Use the query/code tabs to show the matching MongoDB `find`, `findOne`, or `aggregate` call.
- Switch aggregation modes to show average value per type, events per site, events per day, or average value per sensor.
- Insert one live sample event to demonstrate that the UI is reading actual MongoDB data.
- Open `/sensors` to trigger named sensor profiles manually and insert new event documents.

## Architecture

```text
Browser UI -> Flask API -> PyMongo repository -> MongoDB collection
                         -> Python seed script
```

The project intentionally avoids authentication, queues, background workers, and production hardening so the data flow remains easy to explain in a live setting.

## Backend Structure

| File | Purpose |
| --- | --- |
| `backend/app.py` | Flask routes and HTTP response handling |
| `backend/database.py` | Lazy MongoDB client and collection access |
| `backend/repository.py` | Small MongoDB persistence interface |
| `backend/query_logic.py` | Filter parsing and aggregation pipeline builders |
| `backend/mongo_format.py` | Readable Mongo shell and PyMongo code examples |
| `backend/sensors.py` | Manual sensor profiles and event generation |
| `scripts/seed.py` | Deterministic seed data loader |

## Pages

| Page | Purpose |
| --- | --- |
| `/` | Browse, filter, inspect, and aggregate sensor events |
| `/sensors` | Manually trigger demo sensors to create new MongoDB documents |

## Configuration

Copy `.env.example` to `.env` if you want to override defaults.

| Variable           | Default                     | Purpose                   |
| ------------------ | --------------------------- | ------------------------- |
| `PORT`             | `3000`                      | Web server port           |
| `MONGO_URI`        | `mongodb://localhost:27017` | MongoDB connection string |
| `MONGO_DB`         | `sensor_demo`               | Database name             |
| `MONGO_COLLECTION` | `sensor_events`             | Collection name           |
