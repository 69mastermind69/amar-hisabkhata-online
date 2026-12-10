
-- ==========================================
-- AMAR HISABKHATA
-- Cloudflare D1 Database Schema
-- ==========================================

PRAGMA foreign_keys = ON;

-- ==========================================
-- PEOPLE TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    name TEXT NOT NULL COLLATE NOCASE UNIQUE,

    createdAt TEXT NOT NULL,

    updatedAt TEXT
);

-- ==========================================
-- TRANSACTIONS TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    personId INTEGER NOT NULL,

    type TEXT NOT NULL
        CHECK (type IN ('deposit', 'withdraw')),

    amount REAL NOT NULL
        CHECK (amount > 0),

    date TEXT NOT NULL,

    note TEXT DEFAULT '',

    createdAt TEXT NOT NULL,

    FOREIGN KEY (personId)
        REFERENCES people(id)
        ON DELETE CASCADE
);

-- ==========================================
-- INDEXES
-- ==========================================

CREATE INDEX IF NOT EXISTS idx_transactions_personId
ON transactions(personId);

CREATE INDEX IF NOT EXISTS idx_transactions_date
ON transactions(date);

CREATE INDEX IF NOT EXISTS idx_transactions_type
ON transactions(type);

-- ==========================================
-- END OF SCHEMA
-- ==========================================
