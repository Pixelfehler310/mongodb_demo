const { closeClient, collectionName, dbName, getCollection } = require("../src/db");

const sites = ["Berlin", "Hamburg", "Munich", "Cologne", "Leipzig"];
const buildings = ["A", "B", "C"];
const rooms = ["Lab-1", "Lab-2", "Hall-1", "Storage", "Roof"];
const vendors = ["Bosch", "Siemens", "Sensirion", "Honeywell"];
const models = ["T-200", "H-80", "P-45", "V-900", "E-10"];
const eventTypes = ["temperature", "humidity", "pressure", "vibration", "power"];

function slug(value) {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function pad(number, length = 2) {
    return String(number).padStart(length, "0");
}

function buildSensors() {
    return Array.from({ length: 30 }, (unused, index) => {
        const site = sites[index % sites.length];
        const building = buildings[index % buildings.length];
        const room = rooms[(index + Math.floor(index / sites.length)) % rooms.length];
        const vendor = vendors[index % vendors.length];

        return {
            sensorId: `sensor-${slug(site)}-${pad(index + 1)}`,
            site,
            building,
            room,
            vendor,
            model: models[index % models.length],
            indoor: room !== "Roof"
        };
    });
}

function unitForType(type) {
    const units = {
        temperature: "C",
        humidity: "%",
        pressure: "hPa",
        vibration: "mm/s",
        power: "W"
    };

    return units[type];
}

function valueForType(type, eventIndex, sensorIndex) {
    const wave = Math.sin((eventIndex + sensorIndex) / 8);
    const offset = (sensorIndex % 7) * 0.37;

    if (type === "humidity") {
        return Number((46 + wave * 14 + offset).toFixed(2));
    }

    if (type === "pressure") {
        return Number((1008 + wave * 12 + offset).toFixed(2));
    }

    if (type === "vibration") {
        return Number((2.1 + Math.abs(wave) * 3 + offset / 3).toFixed(2));
    }

    if (type === "power") {
        return Number((180 + wave * 35 + sensorIndex * 1.2).toFixed(2));
    }

    return Number((20 + wave * 6 + offset).toFixed(2));
}

function buildTags(sensor, type, eventIndex) {
    const tags = new Set();

    tags.add(sensor.indoor ? "indoor" : "outdoor");

    if (sensor.room.startsWith("Lab")) {
        tags.add("lab");
    }

    if (type === "power") {
        tags.add("energy");
    }

    if (type === "humidity") {
        tags.add("humidity-zone");
    }

    if (eventIndex % 11 === 0) {
        tags.add("critical");
    }

    if (eventIndex % 17 === 0) {
        tags.add("calibration");
    }

    if (eventIndex % 19 === 0) {
        tags.add("mobile");
    }

    return Array.from(tags);
}

function buildEvents() {
    const sensors = buildSensors();
    const baseTime = Date.UTC(2026, 4, 16, 10, 15, 0);

    return Array.from({ length: 600 }, (unused, eventIndex) => {
        const sensor = sensors[eventIndex % sensors.length];
        const sensorIndex = sensors.indexOf(sensor);
        const type = eventTypes[(eventIndex + sensorIndex) % eventTypes.length];
        const value = valueForType(type, eventIndex, sensorIndex);
        const timestamp = new Date(baseTime - eventIndex * 17 * 60 * 1000);
        const event = {
            _id: `evt_${1001 + eventIndex}`,
            sensorId: sensor.sensorId,
            timestamp,
            type,
            value,
            unit: unitForType(type),
            tags: buildTags(sensor, type, eventIndex),
            location: {
                site: sensor.site,
                building: sensor.building,
                room: sensor.room
            },
            device: {
                vendor: sensor.vendor,
                model: sensor.model
            },
            metadata: {
                firmware: `v${1 + (sensorIndex % 3)}.${sensorIndex % 10}`,
                batteryPercent: 55 + ((eventIndex + sensorIndex) % 45)
            }
        };

        if (event.tags.includes("critical")) {
            event.alert = {
                level: value > 100 ? "high" : "review",
                acknowledged: eventIndex % 3 === 0
            };
        }

        return event;
    });
}

async function seed() {
    const collection = await getCollection();
    const events = buildEvents();

    await collection.deleteMany({});
    await collection.insertMany(events, { ordered: true });
    await collection.createIndexes([
        { key: { timestamp: -1 }, name: "timestamp_desc" },
        { key: { sensorId: 1 }, name: "sensor_id" },
        { key: { type: 1 }, name: "type" },
        { key: { tags: 1 }, name: "tags" },
        { key: { "location.site": 1 }, name: "location_site" },
        { key: { value: 1 }, name: "value" }
    ]);

    console.log(`Seeded ${events.length} events into ${dbName}.${collectionName}`);
}

seed()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await closeClient();
    });
