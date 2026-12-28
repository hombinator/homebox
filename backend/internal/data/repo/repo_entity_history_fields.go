package repo

import (
	"context"
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/samber/lo"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entity"
	"github.com/sysadminsmedia/homebox/backend/internal/data/ent/entityfield"
	"github.com/sysadminsmedia/homebox/backend/internal/data/types"
)

// Fields with a treatment of their own, named like in the JSON of an entity.
const (
	fieldQuantity   = "quantity"
	fieldStockLevel = "stockLevel"
	fieldParent     = "parent"
	fieldLocation   = "location"
	fieldEntityType = "entityType"
	fieldTags       = "tags"
	fieldCustom     = "custom"
)

// historyField reads and writes one plain value as text.
type historyField struct {
	name string
	get  func(e *ent.Entity) string
	set  func(q *ent.EntityUpdate, value string) error
}

func textField(name string, get func(e *ent.Entity) string, set func(q *ent.EntityUpdate, value string) *ent.EntityUpdate) historyField {
	return historyField{name, get, func(q *ent.EntityUpdate, value string) error {
		set(q, value)
		return nil
	}}
}

func boolField(name string, get func(e *ent.Entity) bool, set func(q *ent.EntityUpdate, value bool) *ent.EntityUpdate) historyField {
	return historyField{
		name,
		func(e *ent.Entity) string { return strconv.FormatBool(get(e)) },
		func(q *ent.EntityUpdate, value string) error {
			set(q, value == "true")
			return nil
		},
	}
}

func numberField(name string, get func(e *ent.Entity) float64, set func(q *ent.EntityUpdate, value float64) *ent.EntityUpdate) historyField {
	return historyField{
		name,
		func(e *ent.Entity) string { return formatNumber(get(e)) },
		func(q *ent.EntityUpdate, value string) error {
			number, err := parseNumber(value)
			if err == nil {
				set(q, number)
			}
			return err
		},
	}
}

func dateField(name string, get func(e *ent.Entity) types.Date, set func(q *ent.EntityUpdate, value types.Date)) historyField {
	return historyField{
		name,
		func(e *ent.Entity) string { return get(e).String() },
		func(q *ent.EntityUpdate, value string) error {
			set(q, types.DateFromString(value))
			return nil
		},
	}
}

// historyFields are the plain values besides the stock. A new column of an
// entity belongs here to show up in the history.
var historyFields = []historyField{
	textField("name", func(e *ent.Entity) string { return e.Name }, (*ent.EntityUpdate).SetName),
	textField("description", func(e *ent.Entity) string { return e.Description }, (*ent.EntityUpdate).SetDescription),
	textField("notes", func(e *ent.Entity) string { return e.Notes }, (*ent.EntityUpdate).SetNotes),
	textField("serialNumber", func(e *ent.Entity) string { return e.SerialNumber }, (*ent.EntityUpdate).SetSerialNumber),
	textField("modelNumber", func(e *ent.Entity) string { return e.ModelNumber }, (*ent.EntityUpdate).SetModelNumber),
	textField("manufacturer", func(e *ent.Entity) string { return e.Manufacturer }, (*ent.EntityUpdate).SetManufacturer),
	{
		"assetId",
		func(e *ent.Entity) string { return AssetID(e.AssetID).String() },
		func(q *ent.EntityUpdate, value string) error {
			id, ok := ParseAssetID(value)
			if !ok && value != "" {
				return fmt.Errorf("invalid asset ID %q", value)
			}
			q.SetAssetID(int64(lo.Ternary(ok, id, 0)))
			return nil
		},
	},
	{
		"floor",
		func(e *ent.Entity) string {
			if e.Floor == nil {
				return ""
			}
			return strconv.Itoa(*e.Floor)
		},
		func(q *ent.EntityUpdate, value string) error {
			if value == "" {
				q.ClearFloor()
				return nil
			}
			floor, err := strconv.Atoi(value)
			if err == nil {
				q.SetFloor(floor)
			}
			return err
		},
	},
	{
		"stockMode",
		func(e *ent.Entity) string { return e.StockMode.String() },
		func(q *ent.EntityUpdate, value string) error {
			q.SetStockMode(entity.StockMode(value))
			return entity.StockModeValidator(entity.StockMode(value))
		},
	},
	numberField("stockMin", func(e *ent.Entity) float64 { return e.StockMin }, (*ent.EntityUpdate).SetStockMin),
	numberField("stockTarget", func(e *ent.Entity) float64 { return e.StockTarget }, (*ent.EntityUpdate).SetStockTarget),
	boolField("insured", func(e *ent.Entity) bool { return e.Insured }, (*ent.EntityUpdate).SetInsured),
	boolField("archived", func(e *ent.Entity) bool { return e.Archived }, (*ent.EntityUpdate).SetArchived),
	boolField("syncChildEntityLocations", func(e *ent.Entity) bool { return e.SyncChildEntityLocations }, (*ent.EntityUpdate).SetSyncChildEntityLocations),
	boolField("lifetimeWarranty", func(e *ent.Entity) bool { return e.LifetimeWarranty }, (*ent.EntityUpdate).SetLifetimeWarranty),
	dateField("warrantyExpires", func(e *ent.Entity) types.Date { return types.DateFromDBTime(e.WarrantyExpires) }, func(q *ent.EntityUpdate, value types.Date) {
		if value.Time().IsZero() {
			q.ClearWarrantyExpires()
		} else {
			q.SetWarrantyExpires(value.Time())
		}
	}),
	textField("warrantyDetails", func(e *ent.Entity) string { return e.WarrantyDetails }, (*ent.EntityUpdate).SetWarrantyDetails),
	boolField("notifyWarrantyExpiration", func(e *ent.Entity) bool { return e.NotifyWarrantyExpiration }, (*ent.EntityUpdate).SetNotifyWarrantyExpiration),
	dateField("purchaseDate", func(e *ent.Entity) types.Date { return types.DateFromDBTime(e.PurchaseDate) }, func(q *ent.EntityUpdate, value types.Date) {
		if value.Time().IsZero() {
			q.ClearPurchaseDate()
		} else {
			q.SetPurchaseDate(value.Time())
		}
	}),
	textField("purchaseFrom", func(e *ent.Entity) string { return e.PurchaseFrom }, (*ent.EntityUpdate).SetPurchaseFrom),
	numberField("purchasePrice", func(e *ent.Entity) float64 { return e.PurchasePrice }, (*ent.EntityUpdate).SetPurchasePrice),
	dateField("soldDate", func(e *ent.Entity) types.Date { return types.DateFromDBTime(e.SoldDate) }, func(q *ent.EntityUpdate, value types.Date) {
		if value.Time().IsZero() {
			q.ClearSoldDate()
		} else {
			q.SetSoldDate(value.Time())
		}
	}),
	textField("soldTo", func(e *ent.Entity) string { return e.SoldTo }, (*ent.EntityUpdate).SetSoldTo),
	numberField("soldPrice", func(e *ent.Entity) float64 { return e.SoldPrice }, (*ent.EntityUpdate).SetSoldPrice),
	textField("soldNotes", func(e *ent.Entity) string { return e.SoldNotes }, (*ent.EntityUpdate).SetSoldNotes),
}

// stockLevelField is part of the stock, not of the details.
var stockLevelField = historyField{
	fieldStockLevel,
	func(e *ent.Entity) string { return strconv.Itoa(e.StockLevel) },
	func(q *ent.EntityUpdate, value string) error {
		level, err := strconv.Atoi(value)
		if err == nil {
			q.SetStockLevel(level)
		}
		return err
	},
}

func trackedField(name string) (historyField, bool) {
	if name == fieldStockLevel {
		return stockLevelField, true
	}
	return lo.Find(historyFields, func(f historyField) bool { return f.name == name })
}

func formatNumber(value float64) string { return strconv.FormatFloat(value, 'f', -1, 64) }

func parseNumber(value string) (float64, error) { return strconv.ParseFloat(value, 64) }

// stockState is how much there is of an entity.
type stockState struct {
	mode     entity.StockMode
	quantity float64
	level    int
}

func stockOf(e *ent.Entity) stockState { return stockState{e.StockMode, e.Quantity, e.StockLevel} }

func (s stockState) get(field string) string {
	if field == fieldStockLevel {
		return strconv.Itoa(s.level)
	}
	return formatNumber(s.quantity)
}

func (s *stockState) set(field, value string) (err error) {
	if field == fieldStockLevel {
		s.level, err = strconv.Atoi(value)
	} else {
		s.quantity, err = parseNumber(value)
	}
	return err
}

// amount is everything that is left, with an opened unit counted by its level.
func (s stockState) amount() float64 {
	if s.mode != entity.StockModeLevel || s.quantity <= 0 {
		return s.quantity
	}
	return s.quantity - 1 + float64(s.level)/100
}

func diffStock(before, after stockState) []types.EntityChange {
	var changes []types.EntityChange
	for _, field := range []string{fieldQuantity, fieldStockLevel} {
		if from, to := before.get(field), after.get(field); from != to {
			changes = append(changes, types.EntityChange{Field: field, From: from, To: to})
		}
	}
	return changes
}

// referencedIDs returns what a reference of an entity points to.
func referencedIDs(e *ent.Entity, field string) []uuid.UUID {
	ids, _ := reference(e, field)
	return ids
}

func reference(e *ent.Entity, field string) (ids []uuid.UUID, names string) {
	one := func(id uuid.UUID, name string) ([]uuid.UUID, string) { return []uuid.UUID{id}, name }
	switch field {
	case fieldParent:
		if p := e.Edges.Parent; p != nil {
			return one(p.ID, p.Name)
		}
	case fieldLocation:
		if l := e.Edges.Location; l != nil {
			return one(l.ID, l.Name)
		}
	case fieldEntityType:
		if t := e.Edges.EntityType; t != nil {
			return one(t.ID, t.Name)
		}
	case fieldTags:
		tags := slices.SortedFunc(slices.Values(e.Edges.Tag), func(a, b *ent.Tag) int {
			return strings.Compare(a.Name+a.ID.String(), b.Name+b.ID.String())
		})
		ids = lo.Map(tags, func(t *ent.Tag, _ int) uuid.UUID { return t.ID })
		return ids, strings.Join(lo.Map(tags, func(t *ent.Tag, _ int) string { return t.Name }), ", ")
	}
	return nil, ""
}

func diffReferences(before, after *ent.Entity, fields ...string) []types.EntityChange {
	var changes []types.EntityChange
	for _, field := range fields {
		fromIDs, from := reference(before, field)
		toIDs, to := reference(after, field)
		if !sameIDs(fromIDs, toIDs) {
			changes = append(changes, types.EntityChange{Field: field, From: from, To: to, FromIDs: fromIDs, ToIDs: toIDs})
		}
	}
	return changes
}

func diffPlace(before, after *ent.Entity) []types.EntityChange {
	return diffReferences(before, after, fieldParent, fieldLocation)
}

func diffDetails(before, after *ent.Entity) []types.EntityChange {
	var changes []types.EntityChange
	for _, field := range historyFields {
		if from, to := field.get(before), field.get(after); from != to {
			changes = append(changes, types.EntityChange{Field: field.name, From: from, To: to})
		}
	}
	changes = append(changes, diffReferences(before, after, fieldEntityType, fieldTags)...)
	return append(changes, diffCustom(before.Edges.Fields, after.Edges.Fields)...)
}

func customValue(f *ent.EntityField) string {
	switch f.Type {
	case entityfield.TypeNumber:
		return strconv.Itoa(f.NumberValue)
	case entityfield.TypeBoolean:
		return strconv.FormatBool(f.BooleanValue)
	default:
		return f.TextValue
	}
}

func setCustomValue(ctx context.Context, tx *ent.Tx, id uuid.UUID, value string) error {
	field, err := tx.EntityField.Get(ctx, id)
	if err != nil {
		return err
	}
	q := tx.EntityField.UpdateOne(field)
	switch field.Type {
	case entityfield.TypeNumber:
		number, err := strconv.Atoi(value)
		if err != nil {
			return errCannotUndo
		}
		q.SetNumberValue(number)
	case entityfield.TypeBoolean:
		q.SetBooleanValue(value == "true")
	default:
		q.SetTextValue(value)
	}
	return q.Exec(ctx)
}

// diffCustom matches custom fields by name, as clients may replace a field by a
// new one with the same name instead of changing it.
func diffCustom(before, after []*ent.EntityField) []types.EntityChange {
	var changes []types.EntityChange
	left := slices.Clone(after)
	for _, old := range before {
		i := slices.IndexFunc(left, func(f *ent.EntityField) bool { return f.ID == old.ID && f.Name == old.Name })
		if i < 0 {
			i = slices.IndexFunc(left, func(f *ent.EntityField) bool { return f.Name == old.Name })
		}
		change := types.EntityChange{Field: fieldCustom, Name: old.Name, From: customValue(old), FromIDs: []uuid.UUID{old.ID}}
		if i >= 0 {
			change.To, change.ToIDs = customValue(left[i]), []uuid.UUID{left[i].ID}
			left = slices.Delete(left, i, i+1)
			if change.From == change.To {
				continue
			}
		}
		changes = append(changes, change)
	}
	for _, added := range left {
		changes = append(changes, types.EntityChange{
			Field: fieldCustom, Name: added.Name, To: customValue(added), ToIDs: []uuid.UUID{added.ID},
		})
	}
	return changes
}
