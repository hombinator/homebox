package repo

import (
	"context"
	"testing"

	"github.com/samber/lo"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/sysadminsmedia/homebox/backend/internal/data/types"
)

func TestCreate_WithDetails(t *testing.T) {
	details := EntityCreateDetails{
		EntityStockUpdate: EntityStockUpdate{
			StockMode:   lo.ToPtr("level"),
			StockLevel:  lo.ToPtr(15),
			StockMin:    lo.ToPtr(1.0),
			StockTarget: lo.ToPtr(3.0),
		},
		PurchaseFrom:    "Shop",
		PurchasePrice:   12.5,
		PurchaseDate:    types.DateFromString("2026-12-01"),
		WarrantyExpires: types.DateFromString("2028-12-01"),
	}
	parent := useEntities(t, 1)[0].Parent.ID
	itemType := useItemEntityType(t).ID

	direct := entityFactory()
	direct.EntityTypeID, direct.ParentID, direct.Quantity, direct.EntityCreateDetails = itemType, parent, 2, details
	a, err := tRepos.Entities.Create(as(anna), tGroup.ID, direct)
	require.NoError(t, err)
	b, err := tRepos.Entities.CreateFromTemplate(as(anna), tGroup.ID, EntityCreateFromTemplate{
		Name: "From template", Quantity: 2, ParentID: parent, EntityTypeID: itemType, EntityCreateDetails: details,
	})
	require.NoError(t, err)

	for _, e := range []EntityOut{a, b} {
		assert.Equal(t, "level", e.StockMode)
		assert.Equal(t, 15, e.StockLevel)
		assert.InDelta(t, 1, e.StockMin, 0)
		assert.InDelta(t, 3, e.StockTarget, 0)
		assert.True(t, e.NeedsRestock)
		assert.Equal(t, "Shop", e.PurchaseFrom)
		assert.InDelta(t, 12.5, e.PurchasePrice, 0)
		assert.Equal(t, details.PurchaseDate, e.PurchaseDate)
		assert.Equal(t, details.WarrantyExpires, e.WarrantyExpires)
		// It is part of creating it, not a change of its own.
		assert.Len(t, historyOf(t, e.ID), 1)
		require.NoError(t, tRepos.Entities.Delete(context.Background(), e.ID))
	}
}

func TestCreate_WithoutDetailsTracksNoStock(t *testing.T) {
	e := useEntities(t, 1)[0]
	assert.Equal(t, "none", e.StockMode)
	assert.False(t, e.NeedsRestock)
	assert.Empty(t, e.PurchaseFrom)
}
