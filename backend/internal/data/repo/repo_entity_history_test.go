package repo

import (
	"context"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/samber/lo"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entityevent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/types"
	"github.com/sysadminsmedia/homebox/backend/internal/sys/config"
)

var (
	anna = Actor{ID: uuid.New(), Name: "Anna"}
	ben  = Actor{ID: uuid.New(), Name: "Ben"}
)

func as(actor Actor) context.Context { return WithActor(context.Background(), actor) }

func historyOf(t *testing.T, id uuid.UUID) []EntityEvent {
	t.Helper()
	got, err := tRepos.Entities.GetHistory(context.Background(), tGroup.ID, EntityEventQuery{EntityID: id})
	require.NoError(t, err)
	assert.Equal(t, len(got.Items), got.Total)
	return got.Items
}

func patchAs(t *testing.T, actor Actor, id uuid.UUID, data EntityPatch) {
	t.Helper()
	data.ID = id
	require.NoError(t, tRepos.Entities.Patch(as(actor), tGroup.ID, id, data))
}

func delta(amount float64) EntityPatch { return EntityPatch{QuantityDelta: &amount} }

func quantityOf(t *testing.T, id uuid.UUID) float64 {
	t.Helper()
	got, err := tRepos.Entities.GetOneByGroup(context.Background(), tGroup.ID, id)
	require.NoError(t, err)
	return got.Quantity
}

func setQuantity(t *testing.T, id uuid.UUID, quantity float64) {
	t.Helper()
	require.NoError(t, tRepos.Entities.Patch(context.Background(), tGroup.ID, id, EntityPatch{ID: id, Quantity: &quantity}))
}

func TestHistory_CreatedAndDeleted(t *testing.T) {
	data := entityFactory()
	data.EntityTypeID = useItemEntityType(t).ID
	data.ParentID = useEntities(t, 1)[0].Parent.ID
	e, err := tRepos.Entities.Create(as(anna), tGroup.ID, data)
	require.NoError(t, err)

	events := historyOf(t, e.ID)
	require.Len(t, events, 1)
	assert.Equal(t, "created", events[0].Kind)
	assert.Equal(t, "Anna", events[0].UserName)
	assert.Equal(t, data.ParentID, *events[0].PlaceID)
	assert.True(t, events[0].EntityExists)
	assert.False(t, events[0].CanUndo)

	require.NoError(t, tRepos.Entities.DeleteByGroup(as(ben), tGroup.ID, e.ID))
	events = historyOf(t, e.ID)
	require.Len(t, events, 2)
	assert.Equal(t, "deleted", events[0].Kind)
	assert.Equal(t, data.Name, events[0].EntityName)
	assert.NotEmpty(t, events[0].PlaceName)
	assert.False(t, events[0].EntityExists)
	assert.False(t, events[0].CanUndo)
}

func TestHistory_WithoutActorNothingIsRecorded(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 7)
	require.NoError(t, tRepos.Entities.Patch(WithoutHistory(as(anna)), tGroup.ID, e.ID, delta(1)))
	assert.Empty(t, historyOf(t, e.ID))
	assert.InDelta(t, 8, quantityOf(t, e.ID), 0)
}

func TestHistory_ImportRefIsNotAChange(t *testing.T) {
	e := useEntities(t, 1)[0]
	patchAs(t, anna, e.ID, EntityPatch{ImportRef: lo.ToPtr("ref")})
	assert.Empty(t, historyOf(t, e.ID))
}

func TestHistory_StockIsCombined(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 6)

	for range 3 {
		patchAs(t, anna, e.ID, delta(-1))
	}
	events := historyOf(t, e.ID)
	require.Len(t, events, 1)
	assert.Equal(t, 3, events[0].Count)
	assert.Equal(t, []types.EntityChange{{Field: "quantity", From: "6", To: "3"}}, events[0].Changes)

	// Correcting one too many stays in the same entry.
	patchAs(t, anna, e.ID, delta(1))
	events = historyOf(t, e.ID)
	require.Len(t, events, 1)
	assert.Equal(t, "4", events[0].Changes[0].To)

	// Going past the start is something else, such as new ones being bought.
	patchAs(t, anna, e.ID, delta(10))
	require.Len(t, historyOf(t, e.ID), 2)

	// And so is somebody else.
	patchAs(t, ben, e.ID, delta(-1))
	require.Len(t, historyOf(t, e.ID), 3)
}

func TestHistory_StockTakenBackLeavesNothing(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 6)
	patchAs(t, anna, e.ID, delta(-1))
	patchAs(t, anna, e.ID, delta(1))
	assert.Empty(t, historyOf(t, e.ID))
}

func TestHistory_StockIsNotCombinedLater(t *testing.T) {
	tests := []struct {
		name          string
		first, second float64
		pause         time.Duration
		want          int
	}{
		{"going on", -1, -1, stockMergeWindow - time.Minute, 1},
		{"another time", -1, -1, stockMergeWindow + time.Second, 2},
		{"using one after shopping", 10, -1, stockCorrectionWindow + time.Second, 2},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e := useEntities(t, 1)[0]
			setQuantity(t, e.ID, 6)
			patchAs(t, anna, e.ID, delta(tt.first))
			require.NoError(t, tClient.EntityEvent.Update().
				Where(entityevent.EntityID(e.ID)).
				SetHappenedAt(time.Now().Add(-tt.pause)).
				Exec(context.Background()))
			patchAs(t, anna, e.ID, delta(tt.second))
			assert.Len(t, historyOf(t, e.ID), tt.want)
		})
	}
}

func TestHistory_OpenedUnit(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 2)
	require.NoError(t, tRepos.Entities.Patch(context.Background(), tGroup.ID, e.ID, EntityPatch{
		EntityStockUpdate: EntityStockUpdate{StockMode: lo.ToPtr("level"), StockLevel: lo.ToPtr(50)},
	}))

	patchAs(t, anna, e.ID, EntityPatch{EntityStockUpdate: EntityStockUpdate{StockLevel: lo.ToPtr(25)}})
	// The next one is opened: fewer, but at a higher level.
	opened := delta(-1)
	opened.StockLevel = lo.ToPtr(100)
	patchAs(t, anna, e.ID, opened)
	events := historyOf(t, e.ID)
	require.Len(t, events, 1)
	assert.Equal(t, []types.EntityChange{
		{Field: "quantity", From: "2", To: "1"},
		{Field: "stockLevel", From: "50", To: "100"},
	}, events[0].Changes)

	opened = delta(-1)
	opened.StockLevel = lo.ToPtr(100)
	patchAs(t, ben, e.ID, opened)
	got, err := tRepos.Entities.GetOneByGroup(context.Background(), tGroup.ID, e.ID)
	require.NoError(t, err)
	assert.Equal(t, 0, got.StockLevel, "nothing left has no level")
}

func TestHistory_DeltaStopsAtZero(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 0.3)
	patchAs(t, anna, e.ID, delta(-0.1))
	assert.InDelta(t, 0.2, quantityOf(t, e.ID), 0)
	patchAs(t, anna, e.ID, delta(-5))
	assert.InDelta(t, 0, quantityOf(t, e.ID), 0)
}

func TestHistory_UndoStockKeepsLaterChanges(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 6)
	patchAs(t, anna, e.ID, delta(-2))
	patchAs(t, ben, e.ID, delta(10))

	events := historyOf(t, e.ID)
	require.Len(t, events, 2)
	require.True(t, events[1].CanUndo)
	undone, err := tRepos.Entities.UndoEvent(as(ben), tGroup.ID, events[1].ID)
	require.NoError(t, err)
	assert.Equal(t, "Ben", undone.UndoneBy)
	assert.NotNil(t, undone.UndoneAt)
	assert.InDelta(t, 16, quantityOf(t, e.ID), 0)

	// The entry stays, and the undo itself only shows when asked for.
	events = historyOf(t, e.ID)
	require.Len(t, events, 2)
	assert.NotNil(t, events[1].UndoneAt)
	assert.False(t, events[1].CanUndo)
	all, err := tRepos.Entities.GetHistory(context.Background(), tGroup.ID, EntityEventQuery{EntityID: e.ID, IncludeUndo: true})
	require.NoError(t, err)
	require.Len(t, all.Items, 3)
	assert.Equal(t, events[1].ID, *all.Items[0].UndoOf)

	_, err = tRepos.Entities.UndoEvent(as(ben), tGroup.ID, events[1].ID)
	require.ErrorIs(t, err, errCannotUndo)
	assert.InDelta(t, 16, quantityOf(t, e.ID), 0)
}

func TestHistory_UndoCannotGoBelowZero(t *testing.T) {
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 0)
	patchAs(t, anna, e.ID, delta(5))
	patchAs(t, ben, e.ID, delta(-3))
	events := historyOf(t, e.ID)
	assert.False(t, events[1].CanUndo)
	_, err := tRepos.Entities.UndoEvent(as(anna), tGroup.ID, events[1].ID)
	require.ErrorIs(t, err, errCannotUndo)
	assert.InDelta(t, 2, quantityOf(t, e.ID), 0)
	assert.Nil(t, historyOf(t, e.ID)[1].UndoneAt, "a refused undo leaves no mark")
}

func updateOf(e EntityOut) EntityUpdate {
	return EntityUpdate{
		ID: e.ID, Name: e.Name, Description: e.Description, Quantity: e.Quantity,
		ParentID: e.Parent.ID, EntityTypeID: e.EntityType.ID,
	}
}

func TestHistory_DetailsAndUndo(t *testing.T) {
	e := useEntities(t, 1)[0]
	tag, err := tRepos.Tags.Create(context.Background(), tGroup.ID, TagCreate{Name: "History"})
	require.NoError(t, err)
	t.Cleanup(func() { _ = tRepos.Tags.DeleteByGroup(context.Background(), tGroup.ID, tag.ID) })

	data := updateOf(e)
	data.Fields = []EntityFieldData{{Type: "text", Name: "Colour", TextValue: "red"}}
	_, err = tRepos.Entities.UpdateByGroup(context.Background(), tGroup.ID, data)
	require.NoError(t, err)
	before, err := tRepos.Entities.GetOneByGroup(context.Background(), tGroup.ID, e.ID)
	require.NoError(t, err)

	data.Name = "New name"
	data.Notes = "Some notes"
	data.Insured = true
	data.PurchasePrice = 12.5
	data.PurchaseDate = types.DateFromString("2026-12-24")
	data.WarrantyExpires = types.DateFromString("2028-12-24")
	data.AssetID = 42
	data.TagIDs = []uuid.UUID{tag.ID}
	data.Fields = []EntityFieldData{{ID: before.Fields[0].ID, Type: "text", Name: "Colour", TextValue: "blue"}}
	_, err = tRepos.Entities.UpdateByGroup(as(anna), tGroup.ID, data)
	require.NoError(t, err)

	// Saving again without a change adds nothing.
	_, err = tRepos.Entities.UpdateByGroup(as(anna), tGroup.ID, data)
	require.NoError(t, err)

	events := historyOf(t, e.ID)
	require.Len(t, events, 1)
	assert.Equal(t, "updated", events[0].Kind)
	changed := lo.SliceToMap(events[0].Changes, func(c types.EntityChange) (string, string) { return c.Field, c.To })
	assert.Equal(t, map[string]string{
		"name": "New name", "notes": "Some notes", "insured": "true", "purchasePrice": "12.5",
		"purchaseDate": "2026-12-24", "warrantyExpires": "2028-12-24", "assetId": "000-042",
		"tags": "History", "custom": "blue",
	}, changed)

	require.True(t, events[0].CanUndo)
	_, err = tRepos.Entities.UndoEvent(as(ben), tGroup.ID, events[0].ID)
	require.NoError(t, err)
	after, err := tRepos.Entities.GetOneByGroup(context.Background(), tGroup.ID, e.ID)
	require.NoError(t, err)
	after.UpdatedAt = before.UpdatedAt
	assert.Equal(t, before, after)
}

func TestHistory_NoUndoOnceChangedAgain(t *testing.T) {
	e := useEntities(t, 1)[0]
	for _, name := range []string{"First", "Second"} {
		data := updateOf(e)
		data.Name = name
		_, err := tRepos.Entities.UpdateByGroup(as(anna), tGroup.ID, data)
		require.NoError(t, err)
	}
	events := historyOf(t, e.ID)
	require.Len(t, events, 2)
	assert.True(t, events[0].CanUndo)
	assert.False(t, events[1].CanUndo)
	_, err := tRepos.Entities.UndoEvent(as(anna), tGroup.ID, events[1].ID)
	require.ErrorIs(t, err, errCannotUndo)
}

func TestHistory_MovedAndUndo(t *testing.T) {
	e := useEntities(t, 1)[0]
	other := useEntities(t, 1)[0].Parent
	patchAs(t, anna, e.ID, EntityPatch{ParentID: other.ID})

	events := historyOf(t, e.ID)
	require.Len(t, events, 1)
	assert.Equal(t, "moved", events[0].Kind)
	assert.Equal(t, other.Name, events[0].Changes[0].To)
	require.True(t, events[0].CanUndo)

	_, err := tRepos.Entities.UndoEvent(as(anna), tGroup.ID, events[0].ID)
	require.NoError(t, err)
	got, err := tRepos.Entities.GetOneByGroup(context.Background(), tGroup.ID, e.ID)
	require.NoError(t, err)
	assert.Equal(t, e.Parent.ID, got.Parent.ID)
}

func TestHistory_NoUndoIntoItself(t *testing.T) {
	items := useEntities(t, 2)
	outer, inner := items[0], items[1]
	patchAs(t, anna, inner.ID, EntityPatch{ParentID: outer.ID})
	patchAs(t, anna, inner.ID, EntityPatch{ParentID: outer.Parent.ID})
	patchAs(t, anna, outer.ID, EntityPatch{ParentID: inner.ID})
	// Back into the outer one, which is in the inner one by now.
	_, err := tRepos.Entities.UndoEvent(as(anna), tGroup.ID, historyOf(t, inner.ID)[0].ID)
	require.ErrorIs(t, err, errCannotUndo)
	patchAs(t, anna, outer.ID, EntityPatch{ParentID: outer.Parent.ID})
}

func TestHistory_OtherGroupsSeeAndUndoNothing(t *testing.T) {
	ctx := context.Background()
	e := useEntities(t, 1)[0]
	setQuantity(t, e.ID, 6)
	patchAs(t, anna, e.ID, delta(-1))
	event := historyOf(t, e.ID)[0]

	other, err := tRepos.Groups.GroupCreate(ctx, "other", uuid.Nil)
	require.NoError(t, err)
	got, err := tRepos.Entities.GetHistory(ctx, other.ID, EntityEventQuery{EntityID: e.ID})
	require.NoError(t, err)
	assert.Empty(t, got.Items)
	_, err = tRepos.Entities.UndoEvent(as(ben), other.ID, event.ID)
	assert.True(t, ent.IsNotFound(err))
	require.NoError(t, tRepos.Entities.Patch(as(ben), other.ID, e.ID, delta(-1)))
	assert.InDelta(t, 5, quantityOf(t, e.ID), 0)
	assert.Len(t, historyOf(t, e.ID), 1)
}

func TestHistory_FiltersAndPages(t *testing.T) {
	e := useEntities(t, 1)[0]
	other := useEntities(t, 1)[0].Parent
	patchAs(t, anna, e.ID, delta(4))
	patchAs(t, ben, e.ID, EntityPatch{ParentID: other.ID})

	get := func(query EntityEventQuery) []string {
		query.EntityID = e.ID
		got, err := tRepos.Entities.GetHistory(context.Background(), tGroup.ID, query)
		require.NoError(t, err)
		return lo.Map(got.Items, func(event EntityEvent, _ int) string { return event.Kind })
	}
	assert.Equal(t, []string{"moved", "stock"}, get(EntityEventQuery{}))
	assert.Equal(t, []string{"stock"}, get(EntityEventQuery{UserID: anna.ID}))
	assert.Equal(t, []string{"moved"}, get(EntityEventQuery{Kinds: []string{"moved", "created"}}))
	assert.Equal(t, []string{"stock"}, get(EntityEventQuery{Page: 2, PageSize: 1}))
}

func TestHistory_WipeIsOneEntry(t *testing.T) {
	ctx := context.Background()
	g, err := tRepos.Groups.GroupCreate(ctx, "wiped", uuid.Nil)
	require.NoError(t, err)
	et, err := tRepos.EntityTypes.Create(ctx, g.ID, EntityTypeCreate{Name: "Item"})
	require.NoError(t, err)
	for range 2 {
		data := entityFactory()
		data.EntityTypeID = et.ID
		_, err := tRepos.Entities.Create(ctx, g.ID, data)
		require.NoError(t, err)
	}
	_, err = tRepos.Entities.WipeInventory(as(anna), g.ID, false, false, false)
	require.NoError(t, err)
	got, err := tRepos.Entities.GetHistory(ctx, g.ID, EntityEventQuery{})
	require.NoError(t, err)
	require.Len(t, got.Items, 1)
	assert.Equal(t, "wiped", got.Items[0].Kind)
	assert.Equal(t, 2, got.Items[0].Count)
}

// Uses a file with the settings of the real database, as the one in memory
// doesn't wait for locks.
func TestHistory_AtTheSameTime(t *testing.T) {
	ctx := context.Background()
	client, err := ent.Open("sqlite3", "file:"+filepath.Join(t.TempDir(), "hb.db")+"?_pragma=busy_timeout=9999&_pragma=journal_mode=WAL&_fk=1&_time_format=sqlite")
	require.NoError(t, err)
	defer func() { _ = client.Close() }()
	require.NoError(t, client.Schema.Create(ctx))
	repos := New(client, tbus, config.Storage{PrefixPath: "/", ConnString: "file://" + t.TempDir()}, "mem://{{ .Topic }}", config.Thumbnail{}, nil)
	g, err := repos.Groups.GroupCreate(ctx, "busy", uuid.Nil)
	require.NoError(t, err)
	et, err := repos.EntityTypes.Create(ctx, g.ID, EntityTypeCreate{Name: "Item"})
	require.NoError(t, err)
	data := entityFactory()
	data.EntityTypeID = et.ID
	e, err := repos.Entities.Create(ctx, g.ID, data)
	require.NoError(t, err)
	require.NoError(t, repos.Entities.Patch(ctx, g.ID, e.ID, EntityPatch{Quantity: lo.ToPtr(50.0)}))

	const presses = 10
	together := func(f func(actor Actor) error) (failed int) {
		var wg sync.WaitGroup
		errs := make(chan error, 2*presses)
		for i := range 2 * presses {
			wg.Go(func() { errs <- f(lo.Ternary(i%2 == 0, anna, ben)) })
		}
		wg.Wait()
		close(errs)
		for err := range errs {
			if err != nil {
				require.ErrorIs(t, err, errCannotUndo)
				failed++
			}
		}
		return failed
	}

	assert.Zero(t, together(func(actor Actor) error {
		return repos.Entities.Patch(as(actor), g.ID, e.ID, delta(-1))
	}))
	got, err := repos.Entities.GetOneByGroup(ctx, g.ID, e.ID)
	require.NoError(t, err)
	assert.InDelta(t, 30, got.Quantity, 0)
	history, err := repos.Entities.GetHistory(ctx, g.ID, EntityEventQuery{})
	require.NoError(t, err)
	assert.Equal(t, 2*presses, lo.SumBy(history.Items, func(event EntityEvent) int { return event.Count }))

	// Undone once, however many try.
	event := history.Items[0]
	assert.Equal(t, 2*presses-1, together(func(actor Actor) error {
		_, err := repos.Entities.UndoEvent(as(actor), g.ID, event.ID)
		return err
	}))
	got, err = repos.Entities.GetOneByGroup(ctx, g.ID, e.ID)
	require.NoError(t, err)
	assert.InDelta(t, float64(30+event.Count), got.Quantity, 0)
}
