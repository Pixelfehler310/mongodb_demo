from abc import ABC, abstractmethod


class SensorEventStore(ABC):
    @abstractmethod
    def read_single_item(self, item_id: str) -> dict | None:
        pass

    @abstractmethod
    def read_query(self, query: dict, limit: int | None = None) -> list[dict]:
        pass

    @abstractmethod
    def add_single_item(self, item: dict) -> dict:
        pass

    @abstractmethod
    def edit_single_item(self, item_id: str, changes: dict) -> dict | None:
        pass

    @abstractmethod
    def count(self, query: dict | None = None) -> int:
        pass

    @abstractmethod
    def distinct_values(self, field: str) -> list:
        pass

    @abstractmethod
    def time_range(self) -> dict | None:
        pass

    @abstractmethod
    def aggregate(self, pipeline: list) -> list:
        pass

    @abstractmethod
    def replace_all(self, items: list[dict]) -> None:
        pass

    @abstractmethod
    def ensure_indexes(self) -> None:
        pass
