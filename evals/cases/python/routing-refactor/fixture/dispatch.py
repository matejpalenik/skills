def route(data):
    if data["channel"] == "ground":
        return f'ground:{int(data["grams"]) * 2}'
    if data["channel"] == "air":
        return f'air:{int(data["grams"]) * 5}'
    raise ValueError("channel")
