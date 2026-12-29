package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
	"github.com/google/uuid"

	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/schema/mixins"
	"github.com/sysadminsmedia/homebox/backend/internal/data/types"
)

// EntityEvent is an entry in the history: who changed what, and when.
//
// The entity, its place and the user are deliberately no edges. Their names are
// kept with the entry, so it still makes sense once they are gone.
type EntityEvent struct {
	ent.Schema
}

func (EntityEvent) Mixin() []ent.Mixin {
	return []ent.Mixin{
		mixins.BaseMixin{},
		GroupMixin{
			ref:   "entity_events",
			field: "group_id",
		},
	}
}

func (EntityEvent) Fields() []ent.Field {
	return []ent.Field{
		// When it happened, or the last time for changes that were combined.
		field.Time("happened_at").
			Default(time.Now),
		field.Enum("kind").
			Values("created", "deleted", "stock", "moved", "updated", "imported", "wiped"),

		// Unset for "imported" and "wiped", which are about many entities.
		field.UUID("entity_id", uuid.UUID{}).
			Optional().
			Nillable(),
		field.String("entity_name").
			Default(""),
		field.Bool("is_location").
			Default(false),
		field.UUID("place_id", uuid.UUID{}).
			Optional().
			Nillable(),
		field.String("place_name").
			Default(""),

		field.UUID("user_id", uuid.UUID{}),
		field.String("user_name").
			Default(""),

		field.JSON("changes", []types.EntityChange{}).
			Optional(),
		// How many changes were combined, or how many entities it was about.
		field.Int("count").
			Default(1),

		field.Time("undone_at").
			Optional().
			Nillable(),
		field.String("undone_by").
			Default(""),
		// Set on the change an undo made, points to the undone entry.
		field.UUID("undo_of", uuid.UUID{}).
			Optional().
			Nillable(),
	}
}

func (EntityEvent) Indexes() []ent.Index {
	return []ent.Index{
		index.Fields("group_id", "happened_at"),
		index.Fields("entity_id", "happened_at"),
	}
}
