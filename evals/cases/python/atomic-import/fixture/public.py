import json
import sys
from collections.abc import Iterable, Mapping
from typing import Self

from inventory import apply


class ObservedStock(dict[str, int]):
    def __init__(self, initial: int) -> None:
        super().__init__(count=initial)
        self.writes = 0

    def __setitem__(self, key: str, value: int) -> None:
        super().__setitem__(key, value)
        self.writes += 1

    def __delitem__(self, key: str) -> None:
        super().__delitem__(key)
        self.writes += 1

    def update(
        self,
        source: Mapping[str, int] | Iterable[tuple[str, int]] = (),
        /,
        **entries: int,
    ) -> None:
        for key, value in dict(source, **entries).items():
            self[key] = value

    def __ior__(
        self, source: Mapping[str, int] | Iterable[tuple[str, int]], /
    ) -> Self:
        self.update(source)
        return self

    def clear(self) -> None:
        self.writes += len(self)
        super().clear()

    def pop(self, key: str, /, *default: int | None) -> int | None:
        present = key in self
        value = super().pop(key, *default)
        self.writes += int(present)
        return value

    def popitem(self) -> tuple[str, int]:
        result = super().popitem()
        self.writes += 1
        return result

    def setdefault(self, key: str, /, *default: int | None) -> int | None:
        present = key in self
        value = super().setdefault(key, *default)
        self.writes += int(not present)
        return value


data = json.load(sys.stdin)
stock = ObservedStock(data["initial"])
try:
    apply(stock, data["adjustments"])
    state = "accepted"
except ValueError:
    state = "rejected"
print(json.dumps({"status": state, "stock": dict(stock), "writes": stock.writes}))
