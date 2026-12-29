-- +goose Up
ALTER TABLE entities ADD COLUMN stock_mode varchar NOT NULL DEFAULT 'none';
ALTER TABLE entities ADD COLUMN stock_level bigint NOT NULL DEFAULT 100;
ALTER TABLE entities ADD COLUMN stock_min double precision NOT NULL DEFAULT 0;
ALTER TABLE entities ADD COLUMN stock_target double precision NOT NULL DEFAULT 0;
