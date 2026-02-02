import psycopg2

conn = psycopg2.connect(
    host="localhost",
    port=5432,
    dbname="speechmatch_db",
    user=username,
    password=yourpass
)

cursor = conn.cursor()

cursor.execute(
        "SELECT * FROM users"
)

user_rows = cursor.fetchall()

cursor = conn.cursor()
