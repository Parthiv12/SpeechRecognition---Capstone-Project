import os
from pathlib import Path
from dotenv import load_dotenv
from psycopg2.pool import SimpleConnectionPool

ENV_PATH = Path(__file__).resolve().parents[1] / ".env" 
load_dotenv(dotenv_path=ENV_PATH, override=True)

def _require(name: str) -> str:
    val = os.getenv(name)
    if not val:
        raise RuntimeError(f"Missing environment variable: {name} (check backend/.env)")
    return val

pool = SimpleConnectionPool(
    minconn=1,
    maxconn=10,
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", "5432")),
    dbname=_require("DB_NAME"),
    user=_require("DB_USER"),
    password=_require("DB_PASS"),
)

def get_conn():
    return pool.getconn()

def release_conn(conn):
    pool.putconn(conn)
