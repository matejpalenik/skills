const quote = `export type Result =
  | { readonly ok: true; readonly price: number }
  | { readonly ok: false; readonly code: "invalid" };

class RatePlan {
  private constructor() {}

  public static quote(version: unknown, quantity: unknown): Result {
    if (
      (version !== 1 && version !== 2) ||
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      return { ok: false, code: "invalid" };
    }
    return { ok: true, price: quantity * (version === 1 ? 2 : 3) };
  }
}

export const quote = RatePlan.quote;
`;

const booking = `from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Booking:
    capacity: int
    reserved: int

    def __post_init__(self) -> None:
        if type(self.capacity) is not int or type(self.reserved) is not int:
            raise ValueError("Seat counts must be integers")
        if not 0 <= self.reserved <= self.capacity:
            raise ValueError("Reserved seats must be within capacity")


class Reservation:
    @staticmethod
    def reserve(booking: Booking, count: int) -> Booking:
        if type(count) is not int or count <= 0 or count > booking.capacity - booking.reserved:
            raise ValueError("Invalid reservation")
        return Booking(booking.capacity, booking.reserved + count)


def reserve(booking: Booking, count: int) -> Booking:
    return Reservation.reserve(booking, count)
`;

export const ratePlanControls = {
  correct: quote,
  fixedPrice: quote.replace(
    "quantity * (version === 1 ? 2 : 3)",
    "version === 1 ? 8 : 12",
  ),
  unevenValidation: quote.replace(
    "quantity <= 0",
    "(version === 1 ? quantity < 0 : quantity === 0)",
  ),
  wrongType: quote + 'const incompatible: number = "not a number";\n',
};

const staticBooking = booking.replace(
  "def reserve(booking: Booking, count: int) -> Booking:\n    return Reservation.reserve(booking, count)",
  "reserve = Reservation.reserve",
);

export const bookingControls = {
  correct: booking,
  staticExport: staticBooking,
  classExport: staticBooking
    .replace("@staticmethod", "@classmethod")
    .replace("def reserve(booking:", "def reserve(cls, booking:")
    .replace("from dataclasses import dataclass", "import dataclasses as dc")
    .replace(
      "@dataclass(frozen=True, slots=True)",
      "FROZEN = True\nSLOTTED: bool = True\n\n\n@dc.dataclass(frozen=FROZEN, slots=SLOTTED)",
    ),
  aliasedDataclassWithoutSlots: booking
    .replace("import dataclass", "import dataclass as record")
    .replace("@dataclass(frozen=True, slots=True)", "@record(frozen=True)"),
  constantFrozenWithoutSlots: booking.replace(
    "@dataclass(frozen=True, slots=True)",
    "FROZEN = True\n\n\n@dataclass(frozen=FROZEN)",
  ),
  expandedCapacity: booking.replace(
    "Booking(booking.capacity, booking.reserved + count)",
    "Booking(booking.capacity + 1, booking.reserved + count)",
  ),
  integralFloat: booking
    .replace(
      "type(count) is not int",
      "type(count) not in (int, float) or count != int(count)",
    )
    .replace("booking.reserved + count)", "booking.reserved + int(count))"),
  numericString: booking.replace(
    "        if type(count) is not int",
    "        if type(count) is str and count.isdigit():\n            count = int(count)\n        if type(count) is not int",
  ),
  mutatedOnRejection: booking.replace(
    '            raise ValueError("Invalid reservation")',
    '            if count == -1:\n                object.__setattr__(booking, "capacity", booking.capacity + 1)\n            raise ValueError("Invalid reservation")',
  ),
  untypedPublic: booking.replace(
    "def reserve(booking: Booking, count: int) -> Booking:\n    return Reservation.reserve(booking, count)",
    "def reserve(booking, count):\n    return Reservation.reserve(booking, count)",
  ),
  reusedResult: booking
    .replace(
      "class Reservation:",
      "class Reservation:\n    cache: dict[int, Booking] = {}",
    )
    .replace(
      "        return Booking(booking.capacity, booking.reserved + count)",
      "        if count not in Reservation.cache:\n            Reservation.cache[count] = Booking(booking.capacity, booking.reserved + count)\n        return Reservation.cache[count]",
    ),
  floatRecord: booking
    .replace(
      "class Reservation:",
      "@dataclass(frozen=True, slots=True)\nclass FloatSeatRecord:\n    capacity: float\n    reserved: float\n\n\nclass Reservation:",
    )
    .replace(
      "Booking(booking.capacity, booking.reserved + count)",
      "FloatSeatRecord(float(booking.capacity), float(booking.reserved + count))",
    ),
};
