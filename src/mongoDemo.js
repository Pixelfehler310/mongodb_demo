const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 50;

const aggregationLabels = {
    avgByType: "Average value per type",
    eventsBySite: "Events per site",
    eventsPerDay: "Events per day",
    avgBySensor: "Average value per sensor"
};

function parseLimit(rawLimit) {
    const parsedLimit = Number.parseInt(rawLimit, 10);

    if (Number.isNaN(parsedLimit)) {
        return DEFAULT_LIMIT;
    }

    return Math.min(Math.max(parsedLimit, 1), MAX_LIMIT);
}

function parseDate(rawDate) {
    if (!rawDate) {
        return undefined;
    }

    const parsedDate = new Date(rawDate);
    return Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate;
}

function parseNumber(rawNumber) {
    if (rawNumber === undefined || rawNumber === null || rawNumber === "") {
        return undefined;
    }

    const parsedNumber = Number.parseFloat(rawNumber);
    return Number.isNaN(parsedNumber) ? undefined : parsedNumber;
}

function buildEventQuery(params) {
    const query = {};

    if (params.sensorId) {
        query.sensorId = params.sensorId;
    }

    if (params.type) {
        query.type = params.type;
    }

    if (params.tag) {
        query.tags = params.tag;
    }

    if (params.site) {
        query["location.site"] = params.site;
    }

    const fromDate = parseDate(params.from);
    const toDate = parseDate(params.to);
    const timestampQuery = {};

    if (fromDate) {
        timestampQuery.$gte = fromDate;
    }

    if (toDate) {
        timestampQuery.$lte = toDate;
    }

    if (Object.keys(timestampQuery).length > 0) {
        query.timestamp = timestampQuery;
    }

    const minValue = parseNumber(params.minValue);
    const maxValue = parseNumber(params.maxValue);
    const valueQuery = {};

    if (minValue !== undefined) {
        valueQuery.$gte = minValue;
    }

    if (maxValue !== undefined) {
        valueQuery.$lte = maxValue;
    }

    if (Object.keys(valueQuery).length > 0) {
        query.value = valueQuery;
    }

    if (params.search) {
        query.$or = [
            { sensorId: { $regex: params.search, $options: "i" } },
            { type: { $regex: params.search, $options: "i" } },
            { tags: { $regex: params.search, $options: "i" } },
            { "location.site": { $regex: params.search, $options: "i" } },
            { "device.vendor": { $regex: params.search, $options: "i" } }
        ];
    }

    return query;
}

function buildAggregation(kind, matchQuery) {
    if (kind === "eventsBySite") {
        return [
            { $match: matchQuery },
            { $group: { _id: "$location.site", events: { $sum: 1 } } },
            { $sort: { events: -1, _id: 1 } }
        ];
    }

    if (kind === "eventsPerDay") {
        return [
            { $match: matchQuery },
            {
                $group: {
                    _id: { $dateToString: { date: "$timestamp", format: "%Y-%m-%d" } },
                    events: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ];
    }

    if (kind === "avgBySensor") {
        return [
            { $match: matchQuery },
            {
                $group: {
                    _id: "$sensorId",
                    averageValue: { $avg: "$value" },
                    events: { $sum: 1 }
                }
            },
            { $sort: { averageValue: -1 } },
            { $limit: 10 }
        ];
    }

    return [
        { $match: matchQuery },
        {
            $group: {
                _id: "$type",
                averageValue: { $avg: "$value" },
                events: { $sum: 1 }
            }
        },
        { $sort: { _id: 1 } }
    ];
}

function formatKey(key) {
    return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

function formatMongoValue(value, indentLevel = 0) {
    if (value instanceof Date) {
        return `ISODate("${value.toISOString()}")`;
    }

    if (Array.isArray(value)) {
        if (value.length === 0) {
            return "[]";
        }

        const childIndent = "  ".repeat(indentLevel + 1);
        const currentIndent = "  ".repeat(indentLevel);
        const values = value.map((item) => `${childIndent}${formatMongoValue(item, indentLevel + 1)}`).join(",\n");
        return `[\n${values}\n${currentIndent}]`;
    }

    if (value && typeof value === "object") {
        return formatMongoObject(value, indentLevel);
    }

    return JSON.stringify(value);
}

function formatMongoObject(objectValue, indentLevel = 0) {
    const entries = Object.entries(objectValue);

    if (entries.length === 0) {
        return "{}";
    }

    const currentIndent = "  ".repeat(indentLevel);
    const childIndent = "  ".repeat(indentLevel + 1);
    const formattedEntries = entries
        .map(([key, value]) => `${childIndent}${formatKey(key)}: ${formatMongoValue(value, indentLevel + 1)}`)
        .join(",\n");

    return `{\n${formattedEntries}\n${currentIndent}}`;
}

function buildFindDisplay(query, limit, collectionName) {
    return `db.${collectionName}.find(${formatMongoObject(query)})\n  .sort({ timestamp: -1 })\n  .limit(${limit})`;
}

function buildFindCode(query, limit) {
    return `const events = await collection\n  .find(${formatMongoObject(query)})\n  .sort({ timestamp: -1 })\n  .limit(${limit})\n  .toArray();`;
}

function buildFindOneDisplay(id, collectionName) {
    return `db.${collectionName}.findOne(${formatMongoObject({ _id: id })})`;
}

function buildFindOneCode(id) {
    return `const event = await collection.findOne(${formatMongoObject({ _id: id })});`;
}

function buildAggregationDisplay(pipeline, collectionName) {
    return `db.${collectionName}.aggregate(${formatMongoValue(pipeline)})`;
}

function buildAggregationCode(pipeline) {
    return `const result = await collection\n  .aggregate(${formatMongoValue(pipeline)})\n  .toArray();`;
}

module.exports = {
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
};
