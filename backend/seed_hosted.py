"""Load the demo office once, when the hosted database has no users yet."""

import os
import runpy
import sys


def main() -> int:
    flag = os.getenv("SEED_DEMO", "").lower()
    if flag not in {"1", "true", "yes"}:
        print("SEED_DEMO is off")
        return 0

    from sqlalchemy import inspect, text
    from app.core.database import engine

    try:
        tables = inspect(engine).get_table_names()
        if "users" in tables:
            with engine.connect() as connection:
                count = connection.execute(text("SELECT COUNT(*) FROM users")).scalar() or 0
            if count:
                print(f"Demo seed skipped; {count} users already exist")
                return 0
    except Exception as exc:
        print(f"Demo seed check failed: {type(exc).__name__}: {exc}")
        return 1

    print("Loading demo office")
    runpy.run_path("seed.py", run_name="__main__")
    return 0


if __name__ == "__main__":
    sys.exit(main())
