import sqlite3
from contextlib import contextmanager
from . import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS profile(id INTEGER PRIMARY KEY CHECK(id=1), farmer_name TEXT, location TEXT,
  soil_type TEXT, water_availability TEXT, land_area TEXT, preferred_language TEXT, current_crop TEXT,
  sowing_date TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS documents(filename TEXT PRIMARY KEY, size INTEGER, trusted INTEGER DEFAULT 0,
  status TEXT DEFAULT 'uploaded', pages INTEGER DEFAULT 0, empty_pages INTEGER DEFAULT 0,
  chunks INTEGER DEFAULT 0, crops TEXT DEFAULT '[]', error TEXT, uploaded_at TEXT, indexed_at TEXT);
CREATE TABLE IF NOT EXISTS schedules(id INTEGER PRIMARY KEY, crop TEXT, variety TEXT, sowing_date TEXT,
  land_area TEXT, location TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS activities(id INTEGER PRIMARY KEY, schedule_id INTEGER REFERENCES schedules(id) ON DELETE CASCADE,
  stage TEXT, details TEXT, start_date TEXT, end_date TEXT, basis TEXT, sources TEXT, status TEXT DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS diary(id INTEGER PRIMARY KEY, entry_date TEXT, activity_type TEXT, crop TEXT,
  notes TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, conversation_id TEXT, role TEXT, content TEXT,
  meta TEXT, created_at TEXT);
"""


@contextmanager
def connect():
    con = sqlite3.connect(config.DB_PATH, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    with connect() as con:
        con.executescript(SCHEMA)


def query(sql, args=()):
    with connect() as con:
        return [dict(r) for r in con.execute(sql, args).fetchall()]


def execute(sql, args=()):
    with connect() as con:
        return con.execute(sql, args).lastrowid
