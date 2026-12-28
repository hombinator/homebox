-- +goose Up
ALTER TABLE entities ADD COLUMN floor integer;
