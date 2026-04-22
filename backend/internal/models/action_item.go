package models

type ActionItem struct {
	ID          string  `json:"id"`
	MeetingID   string  `json:"meeting_id"`
	AssigneeID  *string `json:"assignee_id,omitempty"`
	Description string  `json:"description"`
	DueDate     *string `json:"due_date,omitempty"` // ISO date (YYYY-MM-DD)
	Status      string  `json:"status"`
	// Enriched fields (not columns) populated on list:
	MeetingTitle  string `json:"meeting_title,omitempty"`
	AssigneeName  string `json:"assignee_name,omitempty"`
	AssigneeEmail string `json:"assignee_email,omitempty"`
}
