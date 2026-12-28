-- +goose Up
create table entity_events
(
    id          uuid                  not null
        primary key,
    created_at  datetime              not null,
    updated_at  datetime              not null,
    happened_at datetime              not null,
    kind        text                  not null,
    entity_id   uuid,
    entity_name text    default ''    not null,
    is_location bool    default false not null,
    place_id    uuid,
    place_name  text    default ''    not null,
    user_id     uuid                  not null,
    user_name   text    default ''    not null,
    changes     json,
    count       integer default 1     not null,
    undone_at   datetime,
    undone_by   text    default ''    not null,
    undo_of     uuid,
    group_id    uuid                  not null
        constraint entity_events_groups_entity_events
            references groups
            on delete cascade
);

create index entityevent_group_id_happened_at
    on entity_events (group_id, happened_at);

create index entityevent_entity_id_happened_at
    on entity_events (entity_id, happened_at);
