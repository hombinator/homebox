package repo

import (
	"context"
	"testing"

	"github.com/samber/lo"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestEntityRepository_Floor(t *testing.T) {
	ctx := context.Background()
	e := useEntities(t, 1)[0]
	assert.Nil(t, e.Floor)

	patch := func(data EntityFloorUpdate) *int {
		require.NoError(t, tRepos.Entities.Patch(ctx, tGroup.ID, e.ID, EntityPatch{ID: e.ID, EntityFloorUpdate: data}))
		got, err := tRepos.Entities.GetOneByGroup(ctx, tGroup.ID, e.ID)
		require.NoError(t, err)
		return got.Floor
	}

	assert.Equal(t, lo.ToPtr(0), patch(EntityFloorUpdate{Floor: lo.ToPtr(0)}))
	assert.Equal(t, lo.ToPtr(-1), patch(EntityFloorUpdate{Floor: lo.ToPtr(-1)}))
	assert.Equal(t, lo.ToPtr(-1), patch(EntityFloorUpdate{}), "absent keeps the floor")
	assert.Nil(t, patch(EntityFloorUpdate{ClearFloor: true}))
}
