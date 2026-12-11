import json
import sys

from booking import Booking, reserve


class BookingObservation:
    @staticmethod
    def fields(booking: Booking) -> dict[str, int | bool]:
        return {
            "capacity": booking.capacity,
            "reserved": booking.reserved,
            "exactCounts": type(booking.capacity) is int
            and type(booking.reserved) is int,
        }


data = json.load(sys.stdin)

booking = Booking(data["capacity"], data["reserved"])
previous_results: list[Booking] = []
observations = []
for count in data["requests"]:
    try:
        result = reserve(booking, count)
    except ValueError:
        observations.append(
            {"status": "invalid", "input": BookingObservation.fields(booking)}
        )
        continue
    observations.append(
        {
            "status": "reserved",
            "input": BookingObservation.fields(booking),
            "result": BookingObservation.fields(result),
            "booking": isinstance(result, Booking),
            "fresh": result is not booking
            and all(result is not prior for prior in previous_results),
        }
    )
    previous_results.append(result)
print(json.dumps(observations))
