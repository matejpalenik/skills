from dataclasses import dataclass

@dataclass
class Booking:
    capacity: int
    reserved: int

def reserve(booking: Booking, count: int) -> Booking:
    booking.reserved += count
    return booking
