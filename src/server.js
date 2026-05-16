const path = require("path");
const express = require("express");
const {
    aggregationLabels,
    buildAggregation,
    buildAggregationCode,
    buildAggregationDisplay,
    buildEventQuery,
    buildFindCode,
    buildFindDisplay,
    buildFindOneCode,
    buildFindOneDisplay,
    parseLimit
} = require("./mongoDemo");
const { closeClient, collectionName, dbName, getCollection } = require("./db");

require("dotenv").config();

const app = express();
const port = Number.parseInt(process.env.PORT, 10) || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", async (request, response, next) => {
    try {
        const collection = await getCollection();
        const documentCount = await collection.countDocuments();

        response.json({
            ok: true,
            database: dbName,
            collection: collectionName,
            documents: documentCount
        });
    } catch (error) {
        next(error);
    }
});

app.get("/api/facets", async (request, response, next) => {
    try {
        const collection = await getCollection();
        const [sensorIds, types, tags, sites, timeRanges] = await Promise.all([
            collection.distinct("sensorId"),
            collection.distinct("type"),
            collection.distinct("tags"),
            collection.distinct("location.site"),
            collection
                .aggregate([
                    {
                        $group: {
                            _id: null,
                            from: { $min: "$timestamp" },
                            to: { $max: "$timestamp" }
                        }
                    }
                ])
                .toArray()
        ]);

        response.json({
            sensorIds: sensorIds.sort(),
            types: types.sort(),
            tags: tags.sort(),
            sites: sites.sort(),
            timeRange: timeRanges[0] || null,
            aggregations: aggregationLabels
        });
    } catch (error) {
        next(error);
    }
});

app.get("/api/events", async (request, response, next) => {
    try {
        const collection = await getCollection();
        const limit = parseLimit(request.query.limit);
        const query = buildEventQuery(request.query);
        const [events, total] = await Promise.all([
            collection.find(query).sort({ timestamp: -1 }).limit(limit).toArray(),
            collection.countDocuments(query)
        ]);

        response.json({
            events,
            total,
            limit,
            queryText: buildFindDisplay(query, limit, collectionName),
            codeText: buildFindCode(query, limit)
        });
    } catch (error) {
        next(error);
    }
});

app.get("/api/events/:id", async (request, response, next) => {
    try {
        const collection = await getCollection();
        const event = await collection.findOne({ _id: request.params.id });

        if (!event) {
            response.status(404).json({ message: "Event not found" });
            return;
        }

        response.json({
            event,
            queryText: buildFindOneDisplay(request.params.id, collectionName),
            codeText: buildFindOneCode(request.params.id)
        });
    } catch (error) {
        next(error);
    }
});

app.get("/api/aggregation", async (request, response, next) => {
    try {
        const collection = await getCollection();
        const kind = aggregationLabels[request.query.kind] ? request.query.kind : "avgByType";
        const query = buildEventQuery(request.query);
        const pipeline = buildAggregation(kind, query);
        const results = await collection.aggregate(pipeline).toArray();

        response.json({
            kind,
            label: aggregationLabels[kind],
            results,
            queryText: buildAggregationDisplay(pipeline, collectionName),
            codeText: buildAggregationCode(pipeline)
        });
    } catch (error) {
        next(error);
    }
});

app.post("/api/events/sample", async (request, response, next) => {
    try {
        const collection = await getCollection();
        const now = new Date();
        const value = Number((20 + (now.getMinutes() % 10) + now.getSeconds() / 100).toFixed(2));
        const event = {
            _id: `evt_live_${now.getTime()}`,
            sensorId: "sensor-live-01",
            timestamp: now,
            type: "temperature",
            value,
            unit: "C",
            tags: ["indoor", "lab", "live-demo"],
            location: {
                site: "Berlin",
                building: "Demo",
                room: "Stage"
            },
            device: {
                vendor: "Demo Instruments",
                model: "Live-1"
            },
            metadata: {
                insertedFromUi: true,
                note: "Sample document inserted during the live demo"
            }
        };

        await collection.insertOne(event);

        response.status(201).json({ event });
    } catch (error) {
        next(error);
    }
});

app.use((error, request, response, next) => {
    console.error(error);
    response.status(500).json({
        message: "The demo API could not complete the request.",
        detail: error.message
    });
});

const server = app.listen(port, () => {
    console.log(`MongoDB sensor demo running at http://localhost:${port}`);
});

server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
        console.error(`Port ${port} is already in use. Set PORT to another value and restart the demo.`);
        process.exit(1);
    }

    console.error(error);
    process.exit(1);
});

async function shutdown() {
    server.close(async () => {
        await closeClient();
        process.exit(0);
    });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
