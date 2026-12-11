from dispatch import route

import json
import sys
data = json.load(sys.stdin)

try:
    print(json.dumps(route(data)))
except ValueError as error:
    print(json.dumps({"error": str(error)}))
