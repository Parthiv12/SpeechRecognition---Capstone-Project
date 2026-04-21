
# # Added by Parthiv
# # Seeding script for base passages
# # Run with: python -m backend.seed_base_passages

# from backend.db_connection.db import get_conn, release_conn
# from datetime import datetime

# BASE_PASSAGES = [
#     {
#         "title": "The Gettysburg Address",
#         "passage_text": "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal. Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure. We are met on a great battle-field of that war. We have come to dedicate a portion of that field, as a final resting place for those who here gave their lives that that nation might live. It is altogether fitting and proper that we should do this.",
#         "language": "EN",
#         "source": "system",
#     }
# ]


# def seed_base_passages():
#     """Insert base passages into the database if they don't already exist."""
#     conn = get_conn()
#     try:
#         with conn.cursor() as cursor:
#             for passage in BASE_PASSAGES:
#                 # Check if passage already exists
#                 cursor.execute(
#                     "SELECT id FROM reference_passages WHERE title = %s",
#                     (passage["title"],)
#                 )
#                 if cursor.fetchone():
#                     print(f"Passage '{passage['title']}' already exists, skipping...")
#                     continue

#                 # Insert passage
#                 cursor.execute(
#                     """
#                     INSERT INTO reference_passages (title, passage_text, language, source, created_at)
#                     VALUES (%s, %s, %s, %s, %s)
#                     """,
#                     (
#                         passage["title"],
#                         passage["passage_text"],
#                         passage["language"],
#                         passage["source"],
#                         datetime.utcnow(),
#                     )
#                 )
#                 print(f"Inserted '{passage['title']}'")

#             conn.commit()
#     except Exception as e:
#         print(f"Error seeding passages: {e}")
#         conn.rollback()
#     finally:
#         release_conn(conn)


# if __name__ == "__main__":
#     seed_base_passages()
#     print("Seeding complete!")
