package repo

import (
	"context"
	"errors"
	"math"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/rs/zerolog/log"
	"github.com/samber/lo"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entity"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entityevent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/group"
	"github.com/sysadminsmedia/homebox/backend/internal/data/types"
	"github.com/sysadminsmedia/homebox/backend/internal/sys/validate"
)

// stockMergeWindow is how long several changes to the stock count as one, so
// that taking three pieces one by one is a single entry.
const stockMergeWindow = 5 * time.Minute

// stockCorrectionWindow is how long going back counts as having tapped once too
// often. Later it is something else, such as using one right after shopping.
const stockCorrectionWindow = 30 * time.Second

const (
	defaultHistoryPageSize = 50
	maxHistoryPageSize     = 500
)

type (
	EntityEventQuery struct {
		Page     int       `json:"page"     schema:"page"`
		PageSize int       `json:"pageSize" schema:"pageSize"`
		EntityID uuid.UUID `json:"entityId" schema:"entityId"`
		UserID   uuid.UUID `json:"userId"   schema:"userId"`
		Kinds    []string  `json:"kind"     schema:"kind"     validate:"dive,oneof=created deleted stock moved updated imported wiped" enums:"created,deleted,stock,moved,updated,imported,wiped"`
		// IncludeUndo also returns the changes made by undoing others, which are
		// needed to follow a value over time.
		IncludeUndo bool `json:"includeUndo" schema:"includeUndo"`
	}

	EntityEvent struct {
		ID         uuid.UUID `json:"id"`
		HappenedAt time.Time `json:"happenedAt"`
		Kind       string    `json:"kind"       enums:"created,deleted,stock,moved,updated,imported,wiped"`

		// The names are the ones from back then.
		EntityID   *uuid.UUID `json:"entityId,omitempty" extensions:"x-nullable,x-omitempty"`
		EntityName string     `json:"entityName"`
		IsLocation bool       `json:"isLocation"`
		PlaceID    *uuid.UUID `json:"placeId,omitempty"  extensions:"x-nullable,x-omitempty"`
		PlaceName  string     `json:"placeName"`
		UserID     uuid.UUID  `json:"userId"`
		UserName   string     `json:"userName"`

		Changes []types.EntityChange `json:"changes"`
		// Count is how many changes were combined, or how many entities it was about.
		Count int `json:"count"`

		// EntityExists is false once the entity was deleted.
		EntityExists bool `json:"entityExists"`
		// StockMode is how the stock of the entity is tracked now.
		StockMode string     `json:"stockMode"          enums:"none,count,level"`
		CanUndo   bool       `json:"canUndo"`
		UndoneAt  *time.Time `json:"undoneAt,omitempty" extensions:"x-nullable,x-omitempty"`
		UndoneBy  string     `json:"undoneBy"`
		UndoOf    *uuid.UUID `json:"undoOf,omitempty"   extensions:"x-nullable,x-omitempty"`
	}
)

// Actor is the user behind a change.
type Actor struct {
	ID   uuid.UUID
	Name string
}

type (
	actorKey     struct{}
	noHistoryKey struct{}
)

// WithActor sets the user that changes made with the context belong to.
func WithActor(ctx context.Context, actor Actor) context.Context {
	return context.WithValue(ctx, actorKey{}, actor)
}

// WithoutHistory keeps changes made with the context out of the history, for
// bulk actions that get a single entry with RecordBulk instead.
func WithoutHistory(ctx context.Context) context.Context {
	return context.WithValue(ctx, noHistoryKey{}, true)
}

// historyActor returns who to record a change for. Changes the server makes on
// its own have no actor and are not recorded.
func historyActor(ctx context.Context) (Actor, bool) {
	if off, _ := ctx.Value(noHistoryKey{}).(bool); off {
		return Actor{}, false
	}
	actor, ok := ctx.Value(actorKey{}).(Actor)
	return actor, ok && actor.ID != uuid.Nil
}

// lockEntity makes other changes to the entity wait until the transaction ends,
// so what is read afterwards is what gets changed. It has to be the first
// statement: on SQLite a transaction that reads first can't wait for the write
// lock and fails with "database is locked".
func lockEntity(ctx context.Context, tx *ent.Tx, gid, id uuid.UUID) error {
	return tx.Entity.Update().
		Where(entity.ID(id), entity.HasGroupWith(group.ID(gid))).
		SetUpdatedAt(time.Now()).
		Exec(ctx)
}

// loadTracked returns an entity with everything the history keeps track of, or
// nil if there is none in the group.
func loadTracked(ctx context.Context, c *ent.EntityClient, gid, id uuid.UUID) (*ent.Entity, error) {
	found, err := loadAllTracked(ctx, c, gid, []uuid.UUID{id})
	return found[id], err
}

func loadAllTracked(ctx context.Context, c *ent.EntityClient, gid uuid.UUID, ids []uuid.UUID) (map[uuid.UUID]*ent.Entity, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	found, err := c.Query().
		Where(entity.IDIn(ids...), entity.HasGroupWith(group.ID(gid))).
		WithParent().
		WithLocation().
		WithTag().
		WithEntityType().
		WithFields().
		All(ctx)
	if err != nil {
		return nil, err
	}
	return lo.KeyBy(found, func(e *ent.Entity) uuid.UUID { return e.ID }), nil
}

// newEntityEvent starts an entry about an entity, with its names of now.
func newEntityEvent(c *ent.EntityEventClient, gid uuid.UUID, actor Actor, kind entityevent.Kind, e *ent.Entity) *ent.EntityEventCreate {
	q := c.Create().
		SetGroupID(gid).
		SetUserID(actor.ID).
		SetUserName(actor.Name).
		SetKind(kind).
		SetEntityID(e.ID).
		SetEntityName(e.Name).
		SetIsLocation(e.Edges.EntityType != nil && e.Edges.EntityType.IsLocation)
	place := e.Edges.Location
	if place == nil {
		place = e.Edges.Parent
	}
	if place != nil {
		q.SetPlaceID(place.ID).SetPlaceName(place.Name)
	}
	return q
}

// recordCreated adds an entry for a new entity.
func recordCreated(ctx context.Context, tx *ent.Tx, gid, id uuid.UUID) error {
	actor, ok := historyActor(ctx)
	if !ok {
		return nil
	}
	e, err := loadTracked(ctx, tx.Entity, gid, id)
	if err != nil || e == nil {
		return err
	}
	return newEntityEvent(tx.EntityEvent, gid, actor, entityevent.KindCreated, e).Exec(ctx)
}

// recordDeleted adds an entry for an entity that was just deleted.
func recordDeleted(ctx context.Context, tx *ent.Tx, gid uuid.UUID, before *ent.Entity) error {
	actor, ok := historyActor(ctx)
	if !ok || before == nil {
		return nil
	}
	return newEntityEvent(tx.EntityEvent, gid, actor, entityevent.KindDeleted, before).Exec(ctx)
}

// RecordBulk adds a single entry for an action on many entities.
func (r *EntityRepository) RecordBulk(ctx context.Context, gid uuid.UUID, kind entityevent.Kind, count int) {
	actor, ok := historyActor(ctx)
	if !ok || count == 0 {
		return
	}
	err := r.db.EntityEvent.Create().
		SetGroupID(gid).
		SetUserID(actor.ID).
		SetUserName(actor.Name).
		SetKind(kind).
		SetCount(count).
		Exec(ctx)
	if err != nil {
		// The action itself is done and can't be taken back.
		log.Err(err).Str("kind", kind.String()).Msg("failed to record bulk action in the history")
	}
}

// recordChanges compares an entity before and after a change in the same
// transaction and adds one entry per kind of change, each to be undone on its own.
func recordChanges(ctx context.Context, tx *ent.Tx, gid uuid.UUID, before *ent.Entity, undoOf *uuid.UUID) error {
	actor, ok := historyActor(ctx)
	if !ok || before == nil {
		return nil
	}
	after, err := loadTracked(ctx, tx.Entity, gid, before.ID)
	if err != nil || after == nil {
		return err
	}

	if stock := diffStock(stockOf(before), stockOf(after)); len(stock) > 0 {
		merged := false
		if undoOf == nil {
			merged, err = mergeStockEvent(ctx, tx, gid, actor, before, after)
			if err != nil {
				return err
			}
		}
		if !merged {
			q := newEntityEvent(tx.EntityEvent, gid, actor, entityevent.KindStock, after).
				SetChanges(stock).
				SetNillableUndoOf(undoOf)
			if err := q.Exec(ctx); err != nil {
				return err
			}
		}
	}

	for kind, changes := range map[entityevent.Kind][]types.EntityChange{
		entityevent.KindMoved:   diffPlace(before, after),
		entityevent.KindUpdated: diffDetails(before, after),
	} {
		if len(changes) == 0 {
			continue
		}
		q := newEntityEvent(tx.EntityEvent, gid, actor, kind, after).
			SetChanges(changes).
			SetNillableUndoOf(undoOf)
		if err := q.Exec(ctx); err != nil {
			return err
		}
	}
	return nil
}

// mergeStockEvent adds a change to the last entry if the same user is still at
// it: going on in the same direction, or correcting some of it.
func mergeStockEvent(ctx context.Context, tx *ent.Tx, gid uuid.UUID, actor Actor, before, after *ent.Entity) (bool, error) {
	last, err := tx.EntityEvent.Query().
		Where(
			entityevent.GroupID(gid),
			entityevent.EntityID(before.ID),
			entityevent.KindEQ(entityevent.KindStock),
		).
		Order(ent.Desc(entityevent.FieldHappenedAt)).
		First(ctx)
	if ent.IsNotFound(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if last.UserID != actor.ID || last.UndoneAt != nil || last.UndoOf != nil ||
		time.Since(last.HappenedAt) > stockMergeWindow {
		return false, nil
	}

	now := stockOf(before)
	start := now
	for _, change := range last.Changes {
		if now.get(change.Field) != change.To {
			return false, nil
		}
		if err := start.set(change.Field, change.From); err != nil {
			return false, err
		}
	}
	then, mid, end := start.amount(), now.amount(), stockOf(after).amount()
	sameWay := (mid > then) == (end > mid)
	corrected := end >= min(then, mid) && end <= max(then, mid) &&
		time.Since(last.HappenedAt) <= stockCorrectionWindow
	if !sameWay && !corrected {
		return false, nil
	}

	changes := diffStock(start, stockOf(after))
	if len(changes) == 0 {
		// All taken back, as if nothing happened.
		return true, tx.EntityEvent.DeleteOne(last).Exec(ctx)
	}
	return true, tx.EntityEvent.UpdateOne(last).
		SetChanges(changes).
		SetHappenedAt(time.Now()).
		AddCount(1).
		Exec(ctx)
}

// GetHistory returns the history of a group, newest first.
func (r *EntityRepository) GetHistory(ctx context.Context, gid uuid.UUID, query EntityEventQuery) (PaginationResult[EntityEvent], error) {
	ctx, span := entityTracer().Start(ctx, "repo.EntityRepository.GetHistory")
	defer span.End()

	page := max(1, query.Page)
	pageSize := min(maxHistoryPageSize, lo.Ternary(query.PageSize > 0, query.PageSize, defaultHistoryPageSize))
	out := PaginationResult[EntityEvent]{Page: page, PageSize: pageSize, Items: []EntityEvent{}}

	q := r.db.EntityEvent.Query().Where(entityevent.GroupID(gid))
	if query.EntityID != uuid.Nil {
		q.Where(entityevent.EntityID(query.EntityID))
	}
	if query.UserID != uuid.Nil {
		q.Where(entityevent.UserID(query.UserID))
	}
	if len(query.Kinds) > 0 {
		q.Where(entityevent.KindIn(lo.Map(query.Kinds, func(kind string, _ int) entityevent.Kind {
			return entityevent.Kind(kind)
		})...))
	}
	if !query.IncludeUndo {
		q.Where(entityevent.UndoOfIsNil())
	}

	var err error
	if out.Total, err = q.Clone().Count(ctx); err != nil {
		recordSpanError(span, err)
		return out, err
	}
	events, err := q.
		Order(ent.Desc(entityevent.FieldHappenedAt), ent.Desc(entityevent.FieldID)).
		Offset(calculateOffset(page, pageSize)).
		Limit(pageSize).
		All(ctx)
	if err != nil {
		recordSpanError(span, err)
		return out, err
	}

	// What the entities look like now decides what can be undone.
	ids := lo.Uniq(lo.FilterMap(events, func(e *ent.EntityEvent, _ int) (uuid.UUID, bool) {
		return lo.FromPtr(e.EntityID), e.EntityID != nil
	}))
	current, err := loadAllTracked(ctx, r.db.Entity, gid, ids)
	if err != nil {
		recordSpanError(span, err)
		return out, err
	}
	for _, event := range events {
		out.Items = append(out.Items, mapEntityEvent(event, current[lo.FromPtr(event.EntityID)]))
	}
	return out, nil
}

func mapEntityEvent(event *ent.EntityEvent, current *ent.Entity) EntityEvent {
	stockMode := entity.StockModeNone
	if current != nil {
		stockMode = current.StockMode
	}
	return EntityEvent{
		ID:           event.ID,
		HappenedAt:   event.HappenedAt,
		Kind:         event.Kind.String(),
		EntityID:     event.EntityID,
		EntityName:   event.EntityName,
		IsLocation:   event.IsLocation,
		PlaceID:      event.PlaceID,
		PlaceName:    event.PlaceName,
		UserID:       event.UserID,
		UserName:     event.UserName,
		Changes:      lo.Ternary(event.Changes == nil, []types.EntityChange{}, event.Changes),
		Count:        event.Count,
		EntityExists: current != nil,
		StockMode:    string(stockMode),
		CanUndo:      event.UndoneAt == nil && canUndo(event, current),
		UndoneAt:     event.UndoneAt,
		UndoneBy:     event.UndoneBy,
		UndoOf:       event.UndoOf,
	}
}

var errCannotUndo = validate.NewRequestError(
	errors.New("this can't be undone, as it was changed again since"), http.StatusConflict)

// canUndo reports whether the values an entry changed are still the same. Of
// the stock only the difference is taken back, so later changes to it stay.
func canUndo(event *ent.EntityEvent, current *ent.Entity) bool {
	if current == nil || event.UndoOf != nil || len(event.Changes) == 0 {
		return false
	}
	for _, change := range event.Changes {
		switch change.Field {
		case fieldQuantity:
			if quantity, err := undoneQuantity(change, current.Quantity); err != nil || quantity < 0 {
				return false
			}
		case fieldParent, fieldLocation, fieldTags:
			if !sameIDs(referencedIDs(current, change.Field), change.ToIDs) {
				return false
			}
		case fieldCustom:
			// Added or removed custom fields would have to be made up again.
			if len(change.FromIDs) != 1 || !slices.Equal(change.FromIDs, change.ToIDs) {
				return false
			}
			field, ok := lo.Find(current.Edges.Fields, func(f *ent.EntityField) bool { return f.ID == change.ToIDs[0] })
			if !ok || customValue(field) != change.To {
				return false
			}
		default:
			field, ok := trackedField(change.Field)
			if !ok || field.get(current) != change.To {
				return false
			}
		}
	}
	return true
}

func undoneQuantity(change types.EntityChange, quantity float64) (float64, error) {
	from, err := parseNumber(change.From)
	if err != nil {
		return 0, err
	}
	to, err := parseNumber(change.To)
	if err != nil {
		return 0, err
	}
	// Keeps 0.3 from turning into 0.30000000000000004.
	return math.Round((quantity-(to-from))*1e6) / 1e6, nil
}

// UndoEvent takes back what an entry changed.
func (r *EntityRepository) UndoEvent(ctx context.Context, gid, id uuid.UUID) (EntityEvent, error) {
	ctx, span := entityTracer().Start(ctx, "repo.EntityRepository.UndoEvent")
	defer span.End()

	out, err := r.undoEvent(ctx, gid, id)
	if err != nil {
		recordSpanError(span, err)
		return out, err
	}
	r.publishMutationEvent(gid)
	return out, nil
}

func (r *EntityRepository) undoEvent(ctx context.Context, gid, id uuid.UUID) (EntityEvent, error) {
	actor, _ := historyActor(ctx)

	tx, err := r.db.Tx(ctx)
	if err != nil {
		return EntityEvent{}, err
	}
	committed := false
	defer func() {
		if !committed {
			if err := tx.Rollback(); err != nil {
				log.Warn().Err(err).Msg("failed to rollback transaction during undo")
			}
		}
	}()

	// Written first, so of two undos at the same time only one gets through.
	marked, err := tx.EntityEvent.Update().
		Where(entityevent.ID(id), entityevent.GroupID(gid), entityevent.UndoneAtIsNil()).
		SetUndoneAt(time.Now()).
		SetUndoneBy(actor.Name).
		Save(ctx)
	if err != nil {
		return EntityEvent{}, err
	}
	event, err := tx.EntityEvent.Query().Where(entityevent.ID(id), entityevent.GroupID(gid)).Only(ctx)
	if err != nil {
		return EntityEvent{}, err
	}
	if marked == 0 || event.EntityID == nil {
		return EntityEvent{}, errCannotUndo
	}

	if err := lockEntity(ctx, tx, gid, *event.EntityID); err != nil {
		return EntityEvent{}, err
	}
	before, err := loadTracked(ctx, tx.Entity, gid, *event.EntityID)
	if err != nil {
		return EntityEvent{}, err
	}
	if !canUndo(event, before) {
		return EntityEvent{}, errCannotUndo
	}
	if err := applyUndo(ctx, tx, gid, event, before); err != nil {
		return EntityEvent{}, err
	}
	if err := recordChanges(ctx, tx, gid, before, &event.ID); err != nil {
		return EntityEvent{}, err
	}
	if err := tx.Commit(); err != nil {
		return EntityEvent{}, err
	}
	committed = true
	return mapEntityEvent(event, before), nil
}

func applyUndo(ctx context.Context, tx *ent.Tx, gid uuid.UUID, event *ent.EntityEvent, current *ent.Entity) error {
	q := tx.Entity.Update().Where(entity.ID(current.ID), entity.HasGroupWith(group.ID(gid)))

	for _, change := range event.Changes {
		switch change.Field {
		case fieldQuantity:
			quantity, err := undoneQuantity(change, current.Quantity)
			if err != nil {
				return err
			}
			q.SetQuantity(quantity)

		case fieldParent:
			if len(change.FromIDs) == 0 {
				q.ClearParent()
				continue
			}
			parent, err := undoParent(ctx, tx, gid, current.ID, change.FromIDs[0])
			if err != nil {
				return err
			}
			q.SetParentID(parent.ID)
			if parent.Edges.EntityType != nil && parent.Edges.EntityType.IsLocation {
				// See Patch: below a location there is no location of its own.
				q.ClearLocation()
			}

		case fieldLocation:
			if len(change.FromIDs) == 0 {
				q.ClearLocation()
				continue
			}
			location, err := loadTracked(ctx, tx.Entity, gid, change.FromIDs[0])
			if err != nil {
				return err
			}
			if location == nil {
				return errCannotUndo
			}
			q.SetLocationID(location.ID)

		case fieldTags:
			if err := assertTagsInGroup(ctx, tx.Tag, gid, change.FromIDs); err != nil {
				return errCannotUndo
			}
			if err := patchSyncTags(ctx, tx, gid, current.ID, change.FromIDs); err != nil {
				return err
			}

		case fieldCustom:
			if err := setCustomValue(ctx, tx, change.FromIDs[0], change.From); err != nil {
				return err
			}

		default:
			field, ok := trackedField(change.Field)
			if !ok {
				return errCannotUndo
			}
			if err := field.set(q, change.From); err != nil {
				return err
			}
		}
	}
	return q.Exec(ctx)
}

// undoParent returns the parent to move back to, unless it is gone or was put
// inside the entity itself in the meantime.
func undoParent(ctx context.Context, tx *ent.Tx, gid, id, parentID uuid.UUID) (*ent.Entity, error) {
	parent, err := loadTracked(ctx, tx.Entity, gid, parentID)
	if err != nil {
		return nil, err
	}
	seen := map[uuid.UUID]bool{}
	for above := parent; above != nil && !seen[above.ID]; {
		if above.ID == id {
			return nil, errCannotUndo
		}
		seen[above.ID] = true
		if above.Edges.Parent == nil {
			return parent, nil
		}
		if above, err = loadTracked(ctx, tx.Entity, gid, above.Edges.Parent.ID); err != nil {
			return nil, err
		}
	}
	return nil, errCannotUndo
}

func sameIDs(a, b []uuid.UUID) bool {
	byText := func(x, y uuid.UUID) int { return strings.Compare(x.String(), y.String()) }
	return slices.Equal(slices.SortedFunc(slices.Values(a), byText), slices.SortedFunc(slices.Values(b), byText))
}
