package repo

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/samber/lo"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entity"
)

func TestNeedsRestock(t *testing.T) {
	tests := []struct {
		name     string
		mode     entity.StockMode
		quantity float64
		level    int
		minimum  float64
		want     bool
	}{
		{"untracked", entity.StockModeNone, 0, 0, 5, false},
		{"count above minimum", entity.StockModeCount, 4, 100, 3, false},
		{"count at minimum", entity.StockModeCount, 3, 100, 3, true},
		{"count used up", entity.StockModeCount, 0, 100, 0, true},
		{"last one half full", entity.StockModeLevel, 1, 50, 0, false},
		{"last one nearly empty", entity.StockModeLevel, 1, 15, 0, true},
		{"nearly empty with reserve", entity.StockModeLevel, 2, 15, 0, false},
		{"nearly empty at reserve minimum", entity.StockModeLevel, 2, 15, 1, true},
		{"level used up", entity.StockModeLevel, 0, 100, 0, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.want, needsRestock(&ent.Entity{
				StockMode:  tt.mode,
				Quantity:   tt.quantity,
				StockLevel: tt.level,
				StockMin:   tt.minimum,
			}))
		})
	}
}

func TestEntityRepository_Stock(t *testing.T) {
	ctx := context.Background()
	e := useEntities(t, 1)[0]
	assert.Equal(t, "none", e.StockMode)
	assert.False(t, e.NeedsRestock)

	quantity := 3.0
	require.NoError(t, tRepos.Entities.Patch(ctx, tGroup.ID, e.ID, EntityPatch{
		ID:       e.ID,
		Quantity: &quantity,
		EntityStockUpdate: EntityStockUpdate{
			StockMode:   lo.ToPtr("level"),
			StockLevel:  lo.ToPtr(15),
			StockMin:    lo.ToPtr(2.0),
			StockTarget: lo.ToPtr(4.0),
		},
	}))

	// A client that doesn't know about stock leaves it alone.
	update := EntityUpdate{ID: e.ID, Name: e.Name, Quantity: 3}
	if e.EntityType != nil {
		update.EntityTypeID = e.EntityType.ID
	}
	got, err := tRepos.Entities.UpdateByGroup(ctx, tGroup.ID, update)
	require.NoError(t, err)
	assert.Equal(t, "level", got.StockMode)
	assert.Equal(t, 15, got.StockLevel)
	assert.InDelta(t, 2.0, got.StockMin, 0)
	assert.InDelta(t, 4.0, got.StockTarget, 0)
	assert.True(t, got.NeedsRestock)

	duplicate, err := tRepos.Entities.Duplicate(ctx, tGroup.ID, e.ID, DuplicateOptions{})
	require.NoError(t, err)
	t.Cleanup(func() { _ = tRepos.Entities.Delete(ctx, duplicate.ID) })
	assert.NotEqual(t, uuid.Nil, duplicate.ID)
	assert.Equal(t, "level", duplicate.StockMode)
	assert.InDelta(t, 4.0, duplicate.StockTarget, 0)
}

// The query condition has to agree with needsRestock.
func TestEntityRepository_QueryNeedsRestock(t *testing.T) {
	ctx := context.Background()
	entities := useEntities(t, 6)

	var want []uuid.UUID
	for i, stock := range []struct {
		mode              string
		quantity, minimum float64
		level             int
	}{
		{"none", 0, 5, 0},
		{"count", 4, 3, 100},
		{"count", 3, 3, 100},
		{"level", 2, 0, 15},
		{"level", 2, 1, 15},
		{"level", 0, 0, 100},
	} {
		id := entities[i].ID
		require.NoError(t, tRepos.Entities.Patch(ctx, tGroup.ID, id, EntityPatch{
			ID:       id,
			Quantity: &stock.quantity,
			EntityStockUpdate: EntityStockUpdate{
				StockMode: &stock.mode, StockLevel: &stock.level, StockMin: &stock.minimum,
			},
		}))
		got, err := tRepos.Entities.GetOneByGroup(ctx, tGroup.ID, id)
		require.NoError(t, err)
		if got.NeedsRestock {
			want = append(want, id)
		}
	}
	require.Len(t, want, 3)

	result, err := tRepos.Entities.QueryByGroup(ctx, tGroup.ID, EntityQuery{NeedsRestock: true})
	require.NoError(t, err)
	assert.ElementsMatch(t, want, lo.Map(result.Items, func(e EntitySummary, _ int) uuid.UUID { return e.ID }))
}
