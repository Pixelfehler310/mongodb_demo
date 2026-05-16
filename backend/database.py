from pymongo import MongoClient

from backend.settings import Settings


class MongoDatabase:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._client = None

    @property
    def client(self):
        if self._client is None:
            # The MongoClient is created lazily so local startup stays simple and fast for the demo.
            self._client = MongoClient(self.settings.mongo_uri)
        return self._client

    @property
    def collection(self):
        # The demo works against one collection on purpose, which keeps every request easy to trace.
        database = self.client[self.settings.db_name]
        return database[self.settings.collection_name]

    def close(self) -> None:
        if self._client is not None:
            self._client.close()
            self._client = None
