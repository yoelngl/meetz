package models

import "time"

type Meeting struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Description *string   `json:"description,omitempty"`
	OrganizerID string    `json:"organizer_id"`
	RoomID      *string   `json:"room_id,omitempty"`
	StartTime   time.Time `json:"start_time"`
	EndTime     time.Time `json:"end_time"`
	Status      string    `json:"status"`
	CreatedAt   time.Time `json:"created_at"`
}

type Participant struct {
	ID         string `json:"id"`
	MeetingID  string `json:"meeting_id"`
	UserID     string `json:"user_id"`
	Name       string `json:"name"`
	Email      string `json:"email"`
	RSVPStatus string `json:"rsvp_status"`
	Attended   bool   `json:"attended"`
}

type AgendaItem struct {
	ID              string `json:"id"`
	MeetingID       string `json:"meeting_id"`
	Item            string `json:"item"`
	OrderIndex      int    `json:"order_index"`
	DurationMinutes *int   `json:"duration_minutes,omitempty"`
}
