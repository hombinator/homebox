-- +goose Up
ALTER TABLE entities ADD COLUMN stock_mode text default 'none' not null;
ALTER TABLE entities ADD COLUMN stock_level integer default 100 not null;
ALTER TABLE entities ADD COLUMN stock_min real default 0 not null;
ALTER TABLE entities ADD COLUMN stock_target real default 0 not null;
