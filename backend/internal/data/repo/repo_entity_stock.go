package repo

import (
	"math"

	"entgo.io/ent/dialect/sql"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entity"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/predicate"
)

// lowStockLevel is the fill level, in percent, at which an opened unit counts
// as nearly used up.
const lowStockLevel = 25

// EntityStockUpdate changes how the stock of an entity is tracked. Absent
// fields keep their value, so clients that don't know about stock can't reset it.
type EntityStockUpdate struct {
	// StockMode is "none", "count" for plain units, or "level" for units that
	// are opened and used up one after the other.
	StockMode *string `json:"stockMode,omitempty" validate:"omitempty,oneof=none count level" enums:"none,count,level" extensions:"x-nullable,x-omitempty"`
	// StockLevel is how full the opened unit is, in percent.
	StockLevel *int `json:"stockLevel,omitempty" validate:"omitempty,min=0,max=100" extensions:"x-nullable,x-omitempty"`
	// StockMin is the number of units left at which to restock. With "level"
	// it counts the unopened ones.
	StockMin *float64 `json:"stockMin,omitempty" validate:"omitempty,min=0" extensions:"x-nullable,x-omitempty"`
	// StockTarget is the number of units after restocking, 0 if unset.
	StockTarget *float64 `json:"stockTarget,omitempty" validate:"omitempty,min=0" extensions:"x-nullable,x-omitempty"`
}

func applyStockUpdate(q *ent.EntityUpdate, data EntityStockUpdate) {
	if data.StockMode != nil {
		q.SetStockMode(entity.StockMode(*data.StockMode))
	}
	if data.StockLevel != nil {
		q.SetStockLevel(*data.StockLevel)
	}
	if data.StockMin != nil {
		q.SetStockMin(*data.StockMin)
	}
	if data.StockTarget != nil {
		q.SetStockTarget(*data.StockTarget)
	}
}

// applyQuantityDelta changes the quantity from what it is right now, which the
// caller has to have locked.
func applyQuantityDelta(q *ent.EntityUpdate, current *ent.Entity, data EntityPatch) {
	quantity := max(0, math.Round((current.Quantity+*data.QuantityDelta)*1e6)/1e6)
	q.SetQuantity(quantity)

	mode := current.StockMode
	if data.StockMode != nil {
		mode = entity.StockMode(*data.StockMode)
	}
	if mode == entity.StockModeLevel && quantity == 0 {
		// Somebody else may have used up the last one in the meantime.
		q.SetStockLevel(0)
	}
}

// needsRestock reports whether an entity is at or below its restock threshold.
func needsRestock(e *ent.Entity) bool {
	switch e.StockMode {
	case entity.StockModeCount:
		return e.Quantity <= e.StockMin
	case entity.StockModeLevel:
		if e.Quantity <= 0 {
			return true
		}
		// One unit is open, the rest is in reserve.
		return e.Quantity-1 <= e.StockMin && e.StockLevel <= lowStockLevel
	default:
		return false
	}
}

// needsRestockPredicate is needsRestock as a query condition.
func needsRestockPredicate() predicate.Entity {
	return entity.Or(
		entity.And(
			entity.StockModeEQ(entity.StockModeCount),
			predicate.Entity(sql.FieldsLTE(entity.FieldQuantity, entity.FieldStockMin)),
		),
		entity.And(
			entity.StockModeEQ(entity.StockModeLevel),
			entity.Or(
				entity.QuantityLTE(0),
				entity.And(
					entity.StockLevelLTE(lowStockLevel),
					func(s *sql.Selector) {
						s.Where(sql.P(func(b *sql.Builder) {
							b.Ident(s.C(entity.FieldQuantity)).WriteString(" - 1 <= ").Ident(s.C(entity.FieldStockMin))
						}))
					},
				),
			),
		),
	)
}
