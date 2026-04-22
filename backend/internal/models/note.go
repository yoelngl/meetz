package models

import "time"

type Note struct {
	ID        string    `json:"id"`
	MeetingID string    `json:"meeting_id"`
	Content   string    `json:"content"`
	CreatedBy *string   `json:"created_by,omitempty"`
	UpdatedAt time.Time `json:"updated_at"`
}
