CREATE TABLE IF NOT EXISTS service_checks (
    scheduled INTEGER PRIMARY KEY,
    checked INTEGER NOT NULL,
    ready INTEGER NOT NULL,
    segments INTEGER NOT NULL,
    overview INTEGER NOT NULL
);
