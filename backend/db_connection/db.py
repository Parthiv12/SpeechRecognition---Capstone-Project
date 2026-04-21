import os
from pathlib import Path
from psycopg2.pool import SimpleConnectionPool
from dotenv import load_dotenv

#File implemented by Ariq Chowdhury
#Edited by Sarah

#Database connection file.
ENV_PATH = Path(__file__).resolve().parent.parent / ".env"   # backend/.env
load_dotenv(dotenv_path=ENV_PATH)


pool = SimpleConnectionPool(
    minconn=1,
    maxconn=10,
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", 5432)),
    dbname=os.getenv("DB_NAME", "speechmatch_db"),
    user=os.getenv("DB_USER"),
    password=os.getenv("DB_PASS"),
)


def get_conn():
    return pool.getconn()


def release_conn(conn):
    pool.putconn(conn)

