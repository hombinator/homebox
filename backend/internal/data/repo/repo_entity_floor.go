package repo

import "github.com/sysadminsmedia/homebox/backend/internal/data/ent"

// EntityFloorUpdate changes the floor a location is on. An absent floor keeps
// its value, so clients that don't know about floors can't reset it.
type EntityFloorUpdate struct {
	// Floor is 0 for the ground floor, negative below it and 100 for the attic.
	Floor *int `json:"floor,omitempty" validate:"omitempty,min=-9,max=100" extensions:"x-nullable,x-omitempty"`
	// ClearFloor removes the floor and wins over Floor.
	ClearFloor bool `json:"clearFloor,omitempty" extensions:"x-nullable,x-omitempty"`
}

func applyFloorUpdate(q *ent.EntityUpdate, data EntityFloorUpdate) {
	switch {
	case data.ClearFloor:
		q.ClearFloor()
	case data.Floor != nil:
		q.SetFloor(*data.Floor)
	}
}
