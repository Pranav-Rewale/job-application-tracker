# Requirements Document

## Introduction

The Job Application Tracker is a web application that helps a job seeker manage their
application pipeline on a Kanban-style board and generate AI-assisted application materials
for each job. Jobs are added by pasting a URL or raw text and appear as cards that move
through five pipeline stages. For any job, the user can generate a tailored "kit" — a cover
letter, rewritten resume bullets, likely interview questions, and a one-page company brief —
produced by Google's Gemini model.

Users authenticate with an email and password before accessing the application. Job and
profile data are persisted server-side and scoped to the authenticated user's account, making
data available across devices and sessions. Gemini API calls are routed through a thin
server-side proxy so the API key is never exposed to the client. The application presents a
clean, modern interface following a dark-canvas design system inspired by Linear's marketing
aesthetic: near-pure-black canvas (#010102), a four-step surface ladder for depth, lavender-blue
(#5e6ad2) as the single chromatic accent, Inter as the body/display typeface, and no atmospheric
gradients or drop shadows.

This document defines requirements only. No implementation is included.

## Glossary

- **Pipeline_Board**: The Kanban-style board that displays job cards organized into stage columns.
- **Stage**: One of the five pipeline columns: Wishlist, Applied, Interviewing, Offer, Rejected.
- **Job**: A tracked job opportunity, including its source content and metadata.
- **Job_Card**: The visual representation of a single Job on the Pipeline_Board.
- **Job_Intake**: The component that accepts a URL or pasted text and creates a Job.
- **URL_Fetcher**: The server-side component that retrieves and extracts text from a job posting URL.
- **Auth_Service**: The server-side component responsible for user registration, login, session management, and access control.
- **Session**: An authenticated user session established after successful login, required to access any protected route.
- **Job_Store**: The server-side persistence layer for Jobs, scoped to the authenticated user's account.
- **Profile_Store**: The server-side persistence layer for the user's reusable background/resume profile, scoped to the authenticated user's account.
- **User_Profile**: The user's saved background text (resume, skills, experience) reused across kits.
- **Kit**: The bundle of four AI-generated outputs for a Job: cover letter, resume bullets, interview questions, and company brief.
- **Kit_Generator**: The component that orchestrates kit generation for a Job.
- **Gemini_Proxy**: The server-side component that holds the Gemini API key and forwards generation requests to the Gemini API.
- **System**: The Job Application Tracker application as a whole.

## Requirements

### Requirement 0: User Authentication

**User Story:** As a job seeker, I want to create an account and log in, so that my data is private to me and available across devices.

#### Acceptance Criteria

1. THE System SHALL provide a registration screen where the user can create an account with an email address (valid RFC 5321 format, up to 254 characters) and a password (8 to 128 characters).
2. WHEN the user submits a registration form with a valid, previously unused email and a conforming password, THE Auth_Service SHALL create the account and establish a Session, and THE System SHALL redirect the user to the Pipeline_Board.
3. IF the user submits a registration form with an email address already associated with an existing account, THEN THE System SHALL reject the registration, SHALL display an error indication that the email is already in use, and SHALL preserve the entered values in the form.
4. IF the user submits a registration form with an email address that does not conform to RFC 5321 format, or a password outside the 8–128 character range, THEN THE System SHALL reject the submission, SHALL display an error indication identifying which field is invalid, and SHALL preserve the entered values in the form.
5. THE System SHALL provide a login screen where a registered user can sign in with their email address and password.
6. WHEN the user submits valid credentials on the login screen, THE Auth_Service SHALL establish a Session and THE System SHALL redirect the user to the Pipeline_Board.
7. IF the user submits incorrect credentials on the login screen, THEN THE System SHALL display an error indication that the credentials are invalid without identifying whether the email or password was incorrect, and SHALL NOT establish a Session.
8. WHEN an unauthenticated user attempts to access any protected route, THE System SHALL redirect the user to the login screen.
9. WHEN an authenticated user requests to log out, THE Auth_Service SHALL invalidate the Session and THE System SHALL redirect the user to the login screen.
10. THE System SHALL maintain the Session across browser refreshes until the user explicitly logs out or the Session expires after 30 days of inactivity.
11. IF the user's Session has expired and they attempt to access a protected route, THEN THE System SHALL redirect the user to the login screen and display an indication that their session has expired.

### Requirement 1: Pipeline Board Display

**User Story:** As a job seeker, I want a Kanban board with fixed pipeline stages, so that I can see the status of every application at a glance.

#### Acceptance Criteria

1. THE Pipeline_Board SHALL display exactly five Stage columns in the left-to-right order: Wishlist, Applied, Interviewing, Offer, Rejected.
2. THE Pipeline_Board SHALL display each Job as exactly one Job_Card within the single Stage column that matches the Job's current Stage value.
3. THE Pipeline_Board SHALL display, in each Stage column header, a numeric count equal to the number of Job_Cards rendered in that column, where the count ranges from 0 to the maximum supported Job total of 1,000.
4. WHERE a Stage column contains zero Jobs, THE Pipeline_Board SHALL display a visible empty-state indicator within that column that is distinct from any Job_Card, and SHALL display a count of 0 in that column header.
5. WHEN the application loads, THE System SHALL retrieve all Jobs from the Job_Store and render every retrieved Job as a Job_Card on the Pipeline_Board within 2 seconds for up to 1,000 Jobs.
6. IF the System fails to retrieve Jobs from the Job_Store during load, THEN THE System SHALL render the five empty Stage columns and SHALL display an error indication informing the user that Jobs could not be loaded.
7. WHEN the Job_Store returns zero Jobs during load, THE Pipeline_Board SHALL render all five Stage columns, each with an empty-state indicator and a count of 0.

### Requirement 2: Add a Job by URL or Text

**User Story:** As a job seeker, I want to add a job by pasting a URL or text, so that I can quickly capture opportunities without manual data entry.

#### Acceptance Criteria

1. WHEN the user submits a job posting URL, THE URL_Fetcher SHALL retrieve the page content within a 30-second timeout and extract up to 50,000 characters of text into the new Job's job description field.
2. WHEN the user submits pasted text of 1 to 50,000 characters, THE Job_Intake SHALL store the pasted text as the new Job's job description field.
3. WHEN a Job is created, THE System SHALL assign the Job to the Wishlist Stage by default.
4. WHEN a Job is created, THE System SHALL record the date and time the Job was added in the user's local time zone.
5. IF the URL_Fetcher cannot retrieve or extract content from the submitted URL, THEN THE System SHALL display an error indication that the URL could not be processed, SHALL NOT create a Job, and SHALL allow the user to paste text instead.
6. IF the user submits a URL and text that are both empty or whitespace-only, THEN THE System SHALL display a validation message and SHALL NOT create a Job.
7. IF the user submits both a non-empty URL and non-empty text in the same action, THEN THE System SHALL use the URL as the content source and SHALL inform the user that the URL took precedence.
8. IF the user submits pasted text exceeding 50,000 characters, THEN THE System SHALL reject the submission, SHALL display an error indication identifying the length constraint, and SHALL NOT create a Job.

### Requirement 3: Job Card Fields and Detail View

**User Story:** As a job seeker, I want each job to track key details, so that I can reference and organize my applications.

#### Acceptance Criteria

1. THE System SHALL store the following fields for each Job: job title (1 to 200 characters), company name (1 to 200 characters), location (0 to 200 characters), salary (0 to 100 characters), original URL (0 to 2,048 characters), date added, free-form notes (0 to 10,000 characters), and full job description text (0 to 20,000 characters).
2. THE Job_Card SHALL display the job title and company name on its front.
3. WHEN the user selects a Job_Card, THE System SHALL display a detail view showing all stored fields for that Job.
4. WHILE the detail view is open, THE System SHALL allow the user to edit the job title, company name, location, salary, original URL, and notes fields.
5. WHEN the user saves edits in the detail view, THE System SHALL persist the updated field values to the Job_Store.
6. IF persisting edited field values to the Job_Store fails, THEN THE System SHALL display an error message and SHALL preserve the user's unsaved changes in the detail view.
7. WHERE a Job field has no stored value, THE System SHALL display a single consistent, predefined placeholder indicator in place of that field's value in the detail view.
8. IF the user saves edits in the detail view while the job title or company name field is empty, THEN THE System SHALL reject the save, SHALL display an error message indicating which required field is missing, and SHALL preserve the user's unsaved changes in the detail view.
9. IF the user saves edits in the detail view while the original URL field contains a non-empty value that is not a syntactically valid URL, THEN THE System SHALL reject the save, SHALL display an error message indicating the URL is invalid, and SHALL preserve the user's unsaved changes in the detail view.
10. IF the user saves edits in the detail view while any editable field exceeds its maximum character length defined in criterion 1, THEN THE System SHALL reject the save, SHALL display an error message indicating which field exceeds its limit, and SHALL preserve the user's unsaved changes in the detail view.

### Requirement 4: Move Jobs Between Stages

**User Story:** As a job seeker, I want to drag cards between columns, so that I can update an application's status as it progresses.

#### Acceptance Criteria

1. WHEN the user drags a Job_Card and drops it onto a different Stage column, THE System SHALL update that Job's Stage to the destination Stage and render the Job_Card in the destination Stage column within 500 milliseconds.
2. WHEN a Job's Stage changes, THE System SHALL persist the new Stage to the Job_Store within 2 seconds of the drop.
3. WHILE a Job_Card is being dragged, THE Pipeline_Board SHALL visually highlight every Stage column other than the Job's current Stage as a valid drop target.
4. WHEN a Job_Card is dropped onto its current Stage column, THE System SHALL leave the Job's Stage unchanged and return the Job_Card to its original position.
5. IF a Job_Card is released outside the boundaries of any Stage column, THEN THE System SHALL leave the Job's Stage unchanged and return the Job_Card to its original Stage column.
6. IF persisting the new Stage to the Job_Store fails, THEN THE System SHALL revert the Job_Card to its original Stage and display an error indication that the status update did not save.

### Requirement 5: Delete a Job

**User Story:** As a job seeker, I want to remove jobs I no longer track, so that my board stays relevant.

#### Acceptance Criteria

1. WHEN the user requests deletion of a Job, THE System SHALL prompt for confirmation that identifies the Job by job title and company name and presents explicit confirm and cancel options.
2. WHEN the user confirms deletion, THE System SHALL remove the Job and any associated Kit from the Job_Store.
3. WHEN the System removes a Job after confirmation, THE System SHALL remove the corresponding Job_Card from the Pipeline_Board.
4. IF removing the Job from the Job_Store fails, THEN THE System SHALL display an error indication that the deletion did not complete and SHALL retain the Job and its Job_Card unchanged.
5. IF the user cancels or dismisses the deletion prompt, THEN THE System SHALL retain the Job unchanged.

### Requirement 6: Account Persistence

**User Story:** As a job seeker, I want my board and jobs saved to my account, so that my data remains available across devices and sessions.

#### Acceptance Criteria

1. WHEN a Job is created, modified, or deleted, THE System SHALL persist the change to the Job_Store within 1 second of the action completing.
2. WHEN the application loads and the Job_Store contains one or more Jobs for the authenticated user, THE System SHALL read all Jobs and restore each Job to its saved Stage.
3. WHEN the application loads and the Job_Store contains no Jobs for the authenticated user, THE System SHALL initialize an empty board with all defined Stages present and no Jobs displayed.
4. FOR ALL Jobs, writing a Job to the Job_Store and then reading it back SHALL produce an equivalent Job with identical field values and Stage (round-trip property).
5. IF a read from the Job_Store fails during load, THEN THE System SHALL display a non-blocking error message indicating that saved data could not be loaded and SHALL allow the user to continue using the application.
6. IF a write to the Job_Store fails, THEN THE System SHALL display an error message indicating that the change could not be saved and SHALL retain the unsaved change in the active session.
7. THE System SHALL ensure that a user's Jobs and Profile are only accessible to that user's authenticated Session and SHALL NOT expose any user's data to other users.

### Requirement 7: User Profile Management

**User Story:** As a job seeker, I want to save my resume and background once, so that generated materials are tailored to me without re-entering my details each time.

#### Acceptance Criteria

1. THE System SHALL provide a profile area where the user can enter and save User_Profile background text of 1 to 20,000 characters.
2. WHEN the user saves the User_Profile and persistence to the Profile_Store completes successfully, THE System SHALL display a confirmation indication that the User_Profile was saved.
3. IF the user attempts to save a User_Profile that is empty or exceeds 20,000 characters, THEN THE System SHALL reject the save, SHALL display an error indication identifying the length constraint, and SHALL retain the entered text in the profile area.
4. IF persisting the User_Profile to the Profile_Store fails, THEN THE System SHALL notify the user of the failure, SHALL retain the entered text in the profile area, and SHALL provide a retry option.
5. WHEN the application loads and a User_Profile exists in the Profile_Store, THE System SHALL read the User_Profile from the Profile_Store and display it in the profile area.
6. WHEN the application loads and no User_Profile exists in the Profile_Store, THE System SHALL display an empty profile area.
7. IF reading the User_Profile from the Profile_Store fails during application load, THEN THE System SHALL notify the user of the failure and SHALL provide a retry option.
8. FOR ALL User_Profile values, writing the User_Profile to the Profile_Store and then reading it back SHALL produce identical text (round-trip property).

### Requirement 8: Generate Application Kit

**User Story:** As a job seeker, I want to generate a tailored application kit for a job, so that I can prepare materials quickly using AI.

#### Acceptance Criteria

1. WHEN the user selects a Job_Card, THE System SHALL display a "Generate Kit" control in the Job's detail view.
2. WHEN the user activates "Generate Kit", THE Kit_Generator SHALL request all four Kit outputs in a single action: a tailored cover letter of up to 500 words, between 3 and 8 rewritten resume bullets, exactly five likely interview questions, and a one-page company brief of up to 750 words.
3. WHEN the Kit_Generator requests generation, THE System SHALL provide the Job's job description and the saved User_Profile as inputs to the Gemini_Proxy.
4. WHERE only one of the job description or the User_Profile is available, THE Kit_Generator SHALL proceed with generation using the available input.
5. WHEN the Kit_Generator produces interview questions, THE System SHALL produce exactly five interview questions.
6. WHILE Kit generation is in progress, THE System SHALL display a progress indicator and SHALL disable the "Generate Kit" control.
7. IF the progress indicator fails to display, THEN THE System SHALL proceed with Kit generation.
8. IF no User_Profile has been saved, THEN THE System SHALL prompt the user to add profile background before generating a Kit.
9. WHEN Kit generation completes successfully, THE System SHALL display the four Kit outputs and SHALL re-enable the "Generate Kit" control.
10. IF the Gemini_Proxy returns an error or the request exceeds 60 seconds, THEN THE System SHALL abort generation, SHALL display an error indication, SHALL NOT save a partial Kit, and SHALL re-enable the "Generate Kit" control.

### Requirement 9: View and Reuse Generated Kits

**User Story:** As a job seeker, I want generated kits saved with the job, so that I can revisit and copy the materials later.

#### Acceptance Criteria

1. WHEN a Kit is successfully generated, THE System SHALL persist the Kit and its four outputs with its associated Job in the Job_Store within 5 seconds.
2. WHEN the user opens the detail view of a Job that has a saved Kit, THE System SHALL display all four saved Kit outputs.
3. WHILE the detail view of a Job with a saved Kit is open, THE System SHALL provide a copy-to-clipboard control for each of the four Kit outputs.
4. WHEN the user activates a copy-to-clipboard control, THE System SHALL copy the corresponding Kit output to the clipboard and display a confirmation within 2 seconds.
5. WHEN the user activates "Generate Kit" for a Job that already has a saved Kit and generation succeeds, THE System SHALL replace the existing Kit with the newly generated Kit.
6. IF persisting a generated Kit to the Job_Store fails, THEN THE System SHALL display an error indication, SHALL retain the existing saved Kit if one exists, and SHALL provide a retry option.

### Requirement 10: Gemini Proxy and Key Security

**User Story:** As the application owner, I want AI requests routed through a server-side proxy, so that the Gemini API key is never exposed to the browser.

#### Acceptance Criteria

1. THE Gemini_Proxy SHALL read the Gemini API key from server-side configuration, and the key SHALL NOT appear in any client-delivered response payload, HTML, script, or network response observable in the browser.
2. WHEN the client requests Kit generation, THE System SHALL send the request to the Gemini_Proxy.
3. WHEN the Gemini_Proxy receives a Kit generation request, THE Gemini_Proxy SHALL forward it to the Gemini API.
4. IF the Gemini API returns an error or is unreachable, THEN THE Gemini_Proxy SHALL return an error response indicating the failure type without exposing the API key or internal configuration.
5. WHEN the Gemini_Proxy returns an error response for a Kit generation request, THE System SHALL display an error message indicating the request failed and a retry option to the user.
6. WHERE a retry option is presented, THE System SHALL allow a maximum of 3 retry attempts per Kit generation request before requiring the user to start a new request.
7. IF the Gemini API request exceeds a timeout of 30 seconds, THEN THE Gemini_Proxy SHALL terminate the request and return an error response indicating a timeout occurred.

### Requirement 11: Visual Design

**User Story:** As a job seeker, I want a clean, modern interface, so that the tool is pleasant and easy to use.

#### Acceptance Criteria

1. THE System SHALL render all screens on a near-pure-black canvas (#010102) and SHALL NOT render a light-mode theme.
2. THE System SHALL use a four-step surface ladder — surface-1, surface-2, surface-3, surface-4 — lifted above the canvas with 1px hairline borders (#23252a) to convey depth, with no CSS drop shadows on dark surfaces.
3. THE System SHALL use lavender-blue (#5e6ad2) exclusively for: the primary CTA button, the brand mark, focus rings, and link emphasis. No other chromatic accent color SHALL appear on non-product surfaces.
4. THE System SHALL render all body and display type in Inter (weight 400 for body, 600 for display and headings) with negative letter-spacing on display sizes (≥ −0.6px at 28px and larger), falling back to SF Pro Display, -apple-system, system-ui.
5. THE Pipeline_Board SHALL present all Stage columns using identical visual attributes for spacing, typography, and color treatment, and SHALL present all Job_Cards using identical visual attributes for spacing, typography, and color treatment.
6. THE System SHALL use 12px border-radius on cards and panels, 8px on buttons and form inputs, and SHALL NOT use pill-shaped (9999px) buttons for primary or secondary CTAs.
7. WHERE the viewport width is below 768 pixels, THE Pipeline_Board SHALL arrange the Stage columns as a single vertical sequence with no horizontal scrolling, and SHALL keep all controls visible and operable with a minimum tap target height of 44px.
8. WHEN a user action succeeds, THE System SHALL display visible success feedback within 1 second.
9. IF a user action fails, THEN THE System SHALL display visible error feedback within 1 second that the user can dismiss.
