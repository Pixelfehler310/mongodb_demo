const { MongoClient } = require("mongodb");
require("dotenv").config();

const mongoUri = process.env.MONGO_URI || "mongodb://localhost:27017";
const dbName = process.env.MONGO_DB || "sensor_demo";
const collectionName = process.env.MONGO_COLLECTION || "sensor_events";

let client;

async function getClient() {
    if (!client) {
        client = new MongoClient(mongoUri);
        await client.connect();
    }

    return client;
}

async function getCollection() {
    const connectedClient = await getClient();
    return connectedClient.db(dbName).collection(collectionName);
}

async function closeClient() {
    if (client) {
        await client.close();
        client = undefined;
    }
}

module.exports = {
    closeClient,
    collectionName,
    dbName,
    getCollection,
    mongoUri
};
