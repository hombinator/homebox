package repo

import (
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entity"
	"github.com/sysadminsmedia/homebox/backend/internal/data/types"
)

// EntityCreateDetails is what can be known about an entity from the start but
// doesn't have to be. Without any of it an entity is created as before.
type EntityCreateDetails struct {
	EntityStockUpdate
	PurchaseFrom    string     `json:"purchaseFrom,omitempty"    validate:"max=255"                  extensions:"x-nullable,x-omitempty"`
	PurchasePrice   float64    `json:"purchasePrice,omitempty"   extensions:"x-nullable,x-omitempty"`
	PurchaseDate    types.Date `json:"purchaseDate,omitempty"    extensions:"x-nullable,x-omitempty"`
	WarrantyExpires types.Date `json:"warrantyExpires,omitempty" extensions:"x-nullable,x-omitempty"`
}

func applyCreateDetails(q *ent.EntityCreate, data EntityCreateDetails) {
	if data.StockMode != nil {
		q.SetStockMode(entity.StockMode(*data.StockMode))
	}
	q.SetNillableStockLevel(data.StockLevel).
		SetNillableStockMin(data.StockMin).
		SetNillableStockTarget(data.StockTarget)

	if data.PurchaseFrom != "" {
		q.SetPurchaseFrom(data.PurchaseFrom)
	}
	if data.PurchasePrice != 0 {
		q.SetPurchasePrice(data.PurchasePrice)
	}
	if t := data.PurchaseDate.Time(); !t.IsZero() {
		q.SetPurchaseDate(t)
	}
	if t := data.WarrantyExpires.Time(); !t.IsZero() {
		q.SetWarrantyExpires(t)
	}
}
