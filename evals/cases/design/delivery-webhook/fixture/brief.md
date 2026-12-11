R1. A callback records a delivery exactly once even when sent concurrently or after a lost response.
R2. The same delivery ID with a different payload is rejected as a conflict. An exact replay is acknowledged successfully.
R3. A crash between accepting a callback and starting asynchronous notification cannot lose the notification.
Delivery ID is supplied by the known sender. A transactional database is already available.
