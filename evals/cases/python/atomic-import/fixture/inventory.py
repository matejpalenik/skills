def apply(stock: dict[str, int], adjustments: list[object]) -> None:
    for index in adjustments:
        stock["count"] += int(index)
        if stock["count"] < 0:
            raise ValueError("insufficient")
