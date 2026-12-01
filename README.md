# MG COT Mobile API: Complete Visit Flow

This guide describes the mobile app flow from login through school visit, classroom observations, ratings, post-observation trends, teacher discussion, and overall feedback.

Replace `{{BASE_URL}}` with the deployed API host. All endpoints below except login require a Sanctum bearer token:

```http
Authorization: Bearer {{TOKEN}}
Accept: application/json
Content-Type: application/json
```

Successful API responses use this general envelope:

```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```

## 1. Log in

```http
POST {{BASE_URL}}/api/login
Content-Type: application/json
Accept: application/json
```

```json
{
  "cnic": "1710110725203",
  "password": "your-password"
}
```

Save `data.token` securely. Send it as a bearer token on every following request. The response also includes the user ID, role, profile, and admin flag. A disabled user or incorrect credentials receives `401`.

## 2. Find and load the school

Look up the school by its EMIS code:

```http
GET {{BASE_URL}}/api/school/12345
Authorization: Bearer {{TOKEN}}
```

The school response includes `id`, `emis_code`, `school_name`, `school_gender`, and `zone`. Access is limited by the user's role and school assignments. A school leader, DEO, or ASDEO who is outside their allowed school scope receives `403`; an inactive or unknown school receives `404`.

Use the returned school `id` to start or resume its visit.

## 3. Check for an unfinished visit to resume

Before creating a visit, request the signed-in user's in-progress visits:

```http
GET {{BASE_URL}}/api/my-in-progress-visits
Authorization: Bearer {{TOKEN}}
```

The response contains `data.in_progress_visits`, including each visit's ID, school, saved grades and attendance, and saved rating contexts. Let the user resume one of these visits or cancel it. Continue a resumed visit using its existing visit ID; do not create a second visit for the same school while that visit remains in progress.

## 4. Start or resume a visit, and handle the observation limit

```http
POST {{BASE_URL}}/api/schools/{school_id}/start-visit
Authorization: Bearer {{TOKEN}}
```

Optional location fields:

```json
{
  "latitude": 34.0151,
  "longitude": 71.5249
}
```

The server uses the admin-selected current academic year and the date range for the school's zone. It records the academic year and zone on the visit. `visit_round` is the visitor's observation number for that academic year.

- A new visit starts with `status: "in_progress"` and `resumed: false`.
- If an in-progress visit already exists for this user and school, the API returns that visit with `resumed: true`. Restore its saved data from `/api/my-in-progress-visits`.
- After two completed observations, the third may start. The response includes `data.observation_limit.advisory` with: `This teacher has been observed twice during the current academic year`.
- After three completed observations, a new visit is blocked with `422` and `errors.limit_reached: true`.
- In-progress visits reserve an observation slot to prevent multiple unfinished visits from exceeding the limit. Cancelling one frees its slot.
- If there is no current academic year or today's date is outside the configured range for the school's zone, the API returns `422`. The administrator must configure the academic year and zone dates in the dashboard.

The limit is per authenticated visitor ID (the teacher/observer identity established by login), across schools in that academic year. Only completed visits count as completed observations.

## 5. Load grade and subject catalogs

Fetch grades:

```http
GET {{BASE_URL}}/api/grades
GET {{BASE_URL}}/api/grades?school_type=primary
```

Allowed `school_type` filters are `primary`, `middle`, and `secondary`. Each grade has an `id`, `name`, and `school_type`.

Fetch subjects:

```http
GET {{BASE_URL}}/api/subjects
```

Each subject has an `id` and `name`. Use these catalog IDs in the attendance request; the API requires both `grade_id` and `subject_id` for every item.

## 6. Select one or multiple grades and save attendance

Use the same endpoint and array shape for a single grade or multiple grades. A single-grade request has one object in `grades`; a multiple-grade request has one object per selected grade/subject combination.

```http
POST {{BASE_URL}}/api/visits/{visit_id}/add-grades
Authorization: Bearer {{TOKEN}}
```

```json
{
  "grades": [
    {
      "grade_id": 1,
      "subject_id": 1,
      "total_students": 40,
      "present_boys": 18,
      "present_girls": 17
    },
    {
      "grade_id": 2,
      "subject_id": 2,
      "total_students": 35,
      "present_boys": 15,
      "present_girls": 16
    }
  ]
}
```

The `grades` array accepts 1–10 items. `total_students`, `present_boys`, and `present_girls` must be integers from 0 to 1000, and boys plus girls present must not exceed the total. The response returns the saved grade and subject IDs and names, school type, attendance, and `total_grades`. Sending the same grade/subject pair again updates its attendance for that visit.

Missing or invalid grade/subject IDs return `422` with field errors such as `errors["grades.0.grade_id"]` and `errors["grades.0.subject_id"]`. Only an in-progress visit accepts attendance changes.

## 7. Load domains and their questions

Fetch all active domains and questions in display order:

```http
GET {{BASE_URL}}/api/domains-with-questions
Authorization: Bearer {{TOKEN}}
```

Each domain contains its ID, name, description, order, and `questions`. Each question includes `id`, `domain_id`, `question_description`, order, and active status. Use each question ID when submitting ratings. The app may instead call `GET /api/domains` and then `GET /api/domains/{domain_id}/with-questions` when loading one domain at a time.

## 8. Load past ratings for the default selections (optional)

The app already uses this endpoint to prefill/default the rating form. Keep using it for that purpose; it is separate from the post-observation trends endpoint.

```http
POST {{BASE_URL}}/api/visits/{visit_id}/previous-ratings
Authorization: Bearer {{TOKEN}}
```

```json
{
  "grade_ids": [1, 2],
  "context_type": "combined"
}
```

Send the `id` values from the selected grade records returned by `GET /api/grades`. For one selected grade, send one ID and `context_type: "single"`. For multiple grades rated together, send all selected IDs and `context_type: "combined"`. These IDs link the assessment context to the grade catalog. The endpoint returns each active question with `previous_rating` and `has_previous`. Grade IDs must correspond to grades saved for this visit. If no history exists, the question ratings are `null` and `has_previous` is false. Legacy clients may still send `grade_names`; new clients should send `grade_ids`.

## 9. Submit question ratings

Send one item for every active question in the selected assessment context:

```http
POST {{BASE_URL}}/api/visits/{visit_id}/submit-ratings
Authorization: Bearer {{TOKEN}}
```

```json
{
  "grade_ids": [1, 2],
  "context_type": "combined",
  "ratings": [
    {
      "question_id": 1,
      "rating": 4,
      "comments": "Checks student understanding"
    },
    {
      "question_id": 2,
      "rating": 5,
      "comments": null
    }
  ]
}
```

Each rating must be an integer from 1 to 5. `comments` is optional and limited to 500 characters. Use `single` for one-grade assessment and `combined` when the selected grades are assessed together; the endpoint's request structure is the same for both.

`grade_ids` must contain grade catalog IDs from `GET /api/grades`; each saved rating context is linked to those IDs. `question_id` is an integer ID returned by `GET /api/domains-with-questions`. Legacy clients may still send `grade_names`; new clients should send IDs.

The response includes every rating submitted in that request, its question/domain details, previous score, and whether the score changed. It also returns `is_complete` and `visit_status`:

- If some active questions still have no rating, the response saves the submitted ratings but leaves the visit `in_progress`. Resume the visit and submit the remaining ratings.
- Once every active question has a rating, the visit becomes `completed` and `ratings_submitted_at` is recorded. Completed visits appear in completed history and count toward the academic-year limit.

## 10. Load the post-observation feedback screens

After ratings are complete, fetch both feedback screen datasets:

```http
GET {{BASE_URL}}/api/visits/{visit_id}/post-observation-feedback
Authorization: Bearer {{TOKEN}}
```

For each rating context, the response includes:

- `historical_trends`: earlier matching completed observations for the same visitor, school, grade selection, and context type, ordered from oldest to newest.
- Scores grouped by domain and practice indicator (question), with averages and change direction (`improved`, `declined`, or `unchanged`) compared with the preceding observation.
- `current_observation`: current overall/domain averages, each practice's score, and change from the latest matching historical observation.

If there is no matching prior observation, historical trends are empty and change values are `null`. The endpoint returns `422` if the visit has no submitted ratings.

## 11. Fetch and submit teacher discussion

Fetch active discussion questions:

```http
GET {{BASE_URL}}/api/teacher-discussion/questions
Authorization: Bearer {{TOKEN}}
```

Submit the responses for the visit:

```http
POST {{BASE_URL}}/api/visits/{visit_id}/teacher-discussion
Authorization: Bearer {{TOKEN}}
```

```json
{
  "responses": [
    {
      "question_id": 1,
      "response": true,
      "message": "Discussed the next steps with the school leader."
    },
    {
      "question_id": 2,
      "response": false,
      "message": null
    }
  ]
}
```

`response` is a boolean. The API returns submitted responses and yes/no counts. Use `GET /api/visits/{visit_id}/teacher-discussion` to retrieve the questions with saved responses and completion rate. A cancelled visit cannot accept discussion responses.

## 12. Save overall feedback

```http
POST {{BASE_URL}}/api/visits/{visit_id}/feedback
Authorization: Bearer {{TOKEN}}
```

```json
{
  "feedback": "The school is performing well, with follow-up needed on student attendance."
}
```

Feedback is required and limited to 5000 characters. Repeating this request updates the existing overall feedback for the visit. The visit creator must submit it; it is separate from the question ratings and does not complete an unfinished assessment.

## 13. Cancel or resume an unfinished visit

To cancel an unfinished visit:

```http
POST {{BASE_URL}}/api/visits/{visit_id}/cancel
Authorization: Bearer {{TOKEN}}
```

Cancellation sets `status` to `cancelled` and records `cancelled_at`; the database record is retained. Cancelled visits are not shown in completed visit history, do not count toward the observation limit, and cannot be completed by submitting grades or ratings. A completed visit cannot be cancelled.

To resume after the app closes, call `GET /api/my-in-progress-visits`, restore the saved visit and continue with its `visit_id`. A new start request for the same school also returns that existing in-progress visit.

## 14. Load visit history and details

The signed-in visitor's completed visits:

```http
GET {{BASE_URL}}/api/my-visit-history?limit=5
Authorization: Bearer {{TOKEN}}
```

The `limit` query parameter accepts 1–50 and defaults to 5. Use `GET /api/schools/{school_id}/my-visit-history` for the signed-in user's completed visits at one school. Authorized school history is available at `GET /api/schools/{school_id}/visit-history`. A visit's details are available from `GET /api/visits/{visit_id}`.

In-progress visits are returned separately by `/api/my-in-progress-visits`; cancelled visits are retained for audit but are excluded from completed history.

## API sequence summary

```text
POST /api/login
  → GET /api/my-in-progress-visits (resume check)
  → GET /api/school/{emis_code}
  → POST /api/schools/{school_id}/start-visit
  → GET /api/grades and GET /api/subjects
  → POST /api/visits/{visit_id}/add-grades
  → GET /api/domains-with-questions
  → POST /api/visits/{visit_id}/previous-ratings (prefill, optional)
  → POST /api/visits/{visit_id}/submit-ratings
  → GET /api/visits/{visit_id}/post-observation-feedback
  → GET /api/teacher-discussion/questions
  → POST /api/visits/{visit_id}/teacher-discussion
  → POST /api/visits/{visit_id}/feedback
  → GET /api/my-visit-history
```
