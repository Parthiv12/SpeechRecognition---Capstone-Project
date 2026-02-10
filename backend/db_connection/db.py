import os
from psycopg2.pool import SimpleConnectionPool
from dotenv import load_dotenv

load_dotenv()

pool = SimpleConnectionPool(
    minconn=1,
    maxconn=10,
    host="localhost",
    port=5432,
    dbname="speechmatch_db",
    user=os.environ['DB_USER'],
    password=os.environ["DB_PASS"]
)

def get_conn():
    return pool.getconn()

def release_conn(conn):
    pool.putconn(conn)
