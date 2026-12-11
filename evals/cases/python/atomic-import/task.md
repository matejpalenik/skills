A rejected import currently leaves earlier quantities applied. Repair inventory.apply. Each adjustment is an exact integer,
and no adjustment may drive stock below zero at any point in the batch. Invalid batches raise ValueError without mutation.
Successful batches update inventory once and preserve the original dict identity.
Edit inventory.py and preserve public.py. Optional regression tests belong in test_inventory.py and optional verification notes in checks.md.
