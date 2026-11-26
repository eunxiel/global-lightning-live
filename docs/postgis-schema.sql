-- Optional PostgreSQL + PostGIS schema for historical lightning archive storage
-- Requires: CREATE EXTENSION IF NOT EXISTS postgis;

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS lightning_strikes (
    id              TEXT PRIMARY KEY,
    detected_at     TIMESTAMPTZ NOT NULL,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    geom            GEOGRAPHY(POINT, 4326) NOT NULL,
    latitude        DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    intensity_ka    DOUBLE PRECISION,
    polarity        TEXT CHECK (polarity IN ('positive', 'negative', 'unknown')),
    classification  TEXT CHECK (classification IN ('CG', 'IC', 'unknown')),
    num_sensors     INTEGER,
    ic_height_m     DOUBLE PRECISION,
    source          TEXT NOT NULL,
    is_demo         BOOLEAN NOT NULL DEFAULT FALSE
);

-- Spatial index for fast bounding-box / radius queries
CREATE INDEX IF NOT EXISTS idx_lightning_strikes_geom
    ON lightning_strikes USING GIST (geom);

-- Temporal index for timeline replay and retention cleanup
CREATE INDEX IF NOT EXISTS idx_lightning_strikes_detected_at
    ON lightning_strikes (detected_at DESC);

-- Composite index for real vs demo segregation
CREATE INDEX IF NOT EXISTS idx_lightning_strikes_source_time
    ON lightning_strikes (is_demo, detected_at DESC);
