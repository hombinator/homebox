package types

import "github.com/google/uuid"

// EntityChange is one changed value of an entity in its history.
type EntityChange struct {
	// Field is the JSON name of the value, or "custom" for a custom field.
	Field string `json:"field"`
	// Name is the name of the custom field.
	Name string `json:"name,omitempty" extensions:"x-omitempty"`
	// From and To are the values as text: numbers with a decimal point, dates
	// as YYYY-MM-DD, booleans as true or false, and references by name.
	From string `json:"from"`
	To   string `json:"to"`
	// FromIDs and ToIDs are what a reference, such as a parent or tags, points to.
	FromIDs []uuid.UUID `json:"fromIds,omitempty" extensions:"x-omitempty"`
	ToIDs   []uuid.UUID `json:"toIds,omitempty"   extensions:"x-omitempty"`
}
