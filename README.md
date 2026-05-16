# MongoDB Sensor Events Demo

A small, presentation-friendly MongoDB demo that shows how UI filters map to MongoDB documents, queries, application code, and aggregation pipelines.

## Quick Start

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start MongoDB with Docker:

   ```bash
   npm run mongo
   ```

3. Seed deterministic demo data:

   ```bash
   npm run seed
   ```

4. Start the web app:

   ```bash
   npm start
   ```

5. Open `http://localhost:3000`.

If port `3000` is already in use on Windows PowerShell, start the app on another port:

```powershell
$env:PORT=3001; npm start
```

## Demo Flow

- Browse the latest sensor event documents sorted by timestamp.
- Filter by `sensorId`, `type`, time range, tag, nested `location.site`, numeric value range, or text search.
- Select one event to inspect the full stored document.
- Use the query/code tabs to show the matching MongoDB `find`, `findOne`, or `aggregate` call.
- Switch aggregation modes to show average value per type, events per site, events per day, or average value per sensor.
- Insert one live sample event to demonstrate that the UI is reading actual MongoDB data.

## Architecture

```text
Browser UI -> Express API -> MongoDB collection
                         -> Seed script
```

The project intentionally avoids authentication, queues, background workers, and production hardening so the data flow remains easy to explain in a live setting.

## Configuration

Copy `.env.example` to `.env` if you want to override defaults.

| Variable           | Default                     | Purpose                   |
| ------------------ | --------------------------- | ------------------------- |
| `PORT`             | `3000`                      | Web server port           |
| `MONGO_URI`        | `mongodb://localhost:27017` | MongoDB connection string |
| `MONGO_DB`         | `sensor_demo`               | Database name             |
| `MONGO_COLLECTION` | `sensor_events`             | Collection name           |
