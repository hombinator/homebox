-- +goose Up
CREATE TABLE "entity_events" (
    "id" uuid NOT NULL,
    "created_at" timestamptz NOT NULL,
    "updated_at" timestamptz NOT NULL,
    "happened_at" timestamptz NOT NULL,
    "kind" character varying NOT NULL,
    "entity_id" uuid NULL,
    "entity_name" character varying NOT NULL DEFAULT '',
    "is_location" boolean NOT NULL DEFAULT false,
    "place_id" uuid NULL,
    "place_name" character varying NOT NULL DEFAULT '',
    "user_id" uuid NOT NULL,
    "user_name" character varying NOT NULL DEFAULT '',
    "changes" jsonb NULL,
    "count" bigint NOT NULL DEFAULT 1,
    "undone_at" timestamptz NULL,
    "undone_by" character varying NOT NULL DEFAULT '',
    "undo_of" uuid NULL,
    "group_id" uuid NOT NULL,
    PRIMARY KEY ("id"),
    CONSTRAINT "entity_events_groups_entity_events" FOREIGN KEY ("group_id") REFERENCES "groups" ("id") ON UPDATE NO ACTION ON DELETE CASCADE
);
CREATE INDEX "entityevent_group_id_happened_at" ON "entity_events" ("group_id", "happened_at");
CREATE INDEX "entityevent_entity_id_happened_at" ON "entity_events" ("entity_id", "happened_at");
