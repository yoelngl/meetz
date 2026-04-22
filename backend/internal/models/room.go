package models

import "time"

type Room struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Location  *string   `json:"location,omitempty"`
	Capacity  *int      `json:"capacity,omitempty"`
	Equipment []string  `json:"equipment"`
	IsVirtual bool      `json:"is_virtual"`
	CreatedAt time.Time `json:"created_at"`
}
