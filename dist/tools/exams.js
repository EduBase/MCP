import * as z from 'zod/v4';
/*
# Exams (Highest Level in EduBase Hierarchy)

Exams are time-limited, secure instances of Quiz sets in EduBase.
They represent the highest level in the EduBase hierarchy, above both Questions and Quiz sets.

Key characteristics:
- Exams are always created from existing Quiz sets
- They have specific start and end times
- They include additional security features (cheating detection, prevention of simultaneous account access during exam)
- Usually restrict access to hints/solutions
- Generally limited to one attempt per user
- Questions cannot exist directly in Exams without being part of a Quiz set
*/
/* Certificate settings of an exam, returned by every /exam:certificates endpoint (only the state is returned when the certificates are not enabled, and the settings of the items that are not displayed are omitted) */
const EXAM_CERTIFICATES_OUTPUT_SCHEMA = z.object({
    exam: z.string().describe('exam identification string'),
    enabled: z.boolean().describe('certificates are issued for the exam, the configuration itself is only returned when the certificates are enabled'),
    configured: z.boolean().describe('the certificates are configured, so they can be issued'),
    supervisors_only: z.boolean().optional().describe('only the supervisors can issue the certificates, the examinees cannot get their own ones'),
    email_send: z.boolean().optional().describe('the certificates are sent to the examinees in email automatically'),
    email_cc: z.array(z.string()).optional().describe('addresses getting a copy of the certificate emails'),
    email_subject: z.string().optional().describe('custom email subject, empty for the default'),
    email_text: z.string().optional().describe('custom email text (basic HTML), empty for the default'),
    preset: z.string().nullable().optional().describe('identification string of the certificate preset configuring the certificates (see edubase_get_exam_certificates_presets), null if the certificates are configured manually'),
    language: z.string().optional().describe('language of the certificates'),
    title: z.string().optional().describe('title of the certificates'),
    text1: z.string().optional().describe('text displayed under the data of the examinee, the multi line texts (text1, text2 and notes) are returned with basic HTML formatting and line breaks'),
    text2: z.string().optional().describe('text displayed under the results, above the date of the test'),
    text_date: z.string().optional().describe('text displayed before the date of the test'),
    notes: z.string().optional().describe('notes displayed at the bottom of the certificates'),
    show_result: z.boolean().optional().describe('the result of the test is displayed'),
    show_serial: z.boolean().optional().describe('the certificates get a serial number'),
    show_birthdate_birthplace: z.boolean().optional().describe('the birth date and the birth place of the examinee are displayed'),
    show_custom: z.boolean().optional().describe('custom user data is displayed'),
    show_expiration: z.boolean().optional().describe('the certificates expire and their validity is displayed'),
    show_signature: z.boolean().optional().describe('signatures are displayed'),
    show_custom_branding: z.boolean().optional().describe('custom branding (logo and organization name) is displayed'),
    hide_timezone: z.boolean().optional().describe('the timezone information is hidden'),
    download_automatically: z.boolean().optional().describe('the certificate is downloaded automatically when the examinee opens the results page'),
    grading_threshold: z.number().nullable().optional().describe('threshold of the certificates in percentage, overriding the threshold of the grading, null if the threshold of the grading is used'),
    timezone: z.string().nullable().optional().describe('timezone of the dates on the certificates, null if the timezone of the exam is used'),
    custom_fields: z.array(z.string()).optional().describe('custom user data displayed as extra data (only present if show_custom is enabled), the custom user data fields of the exam are identified by their label (see edubase_get_exam_fields), the data fields of the user accounts by their customer_ prefixed name'),
    custom_user_fields: z.array(z.string()).optional().describe('custom user data displayed together with the data of the examinee (only present if show_custom is enabled)'),
    result_format: z.enum(['points-percent-time', 'points-percent', 'points', 'percent']).optional().describe('format of the displayed result (only present if show_result is enabled)'),
    serial_format: z.enum(['prefix-year-index', 'prefix-date-index', 'prefix-index']).nullable().optional().describe('format of the serial numbers (only present if show_serial is enabled)'),
    serial_separator: z.string().optional().describe('separator between the parts of the serial numbers (only present if show_serial is enabled)'),
    serial_prefix: z.string().optional().describe('prefix of the serial numbers (only present if show_serial is enabled)'),
    serial_index_digits: z.number().int().optional().describe('minimum length of the index in the serial numbers (only present if show_serial is enabled)'),
    expiration: z.number().int().optional().describe('validity period of the certificates in days (only present if show_expiration is enabled)'),
    renew: z.union([
        z.boolean(),
        z.number().int(),
    ]).optional().describe('whether the certificates can be renewed (only present if show_expiration is enabled), false: the certificates cannot be renewed, true: the certificates can be renewed any time, number: the number of days the renewal is available from, relative to the expiry (0 is the day of the expiry, negative values open the renewal before it)'),
    manual_renewal: z.boolean().optional().describe('the renewal has to be approved by a supervisor (only present if show_expiration is enabled)'),
    automatic_renewal_approval: z.boolean().optional().describe('the renewal is approved automatically, but it stays revocable (only present if show_expiration is enabled)'),
    expiration_notification_emails: z.array(z.string()).optional().describe('email addresses notified about the expiring certificates (only present if show_expiration is enabled)'),
    signature_user: z.boolean().optional().describe('a signature line is displayed for the examinee (only present if show_signature is enabled)'),
    signature_left: z.boolean().optional().describe('the signature of the first organizer is displayed (only present if show_signature is enabled)'),
    signature_left_line1: z.string().optional().describe('name of the first organizer (only present if show_signature is enabled)'),
    signature_left_line2: z.string().optional().describe('second line of the first signature (only present if show_signature is enabled)'),
    signature_left_line3: z.string().optional().describe('third line of the first signature (only present if show_signature is enabled)'),
    signature_left_line4: z.string().optional().describe('fourth line of the first signature (only present if show_signature is enabled)'),
    signature_left_image: z.boolean().optional().describe('the uploaded image of the first signature is displayed (only present if show_signature is enabled)'),
    signature_right: z.boolean().optional().describe('the signature of the second organizer is displayed (only present if show_signature is enabled)'),
    signature_right_line1: z.string().optional().describe('name of the second organizer (only present if show_signature is enabled)'),
    signature_right_line2: z.string().optional().describe('second line of the second signature (only present if show_signature is enabled)'),
    signature_right_line3: z.string().optional().describe('third line of the second signature (only present if show_signature is enabled)'),
    signature_right_line4: z.string().optional().describe('fourth line of the second signature (only present if show_signature is enabled)'),
    signature_right_image: z.boolean().optional().describe('the uploaded image of the second signature is displayed (only present if show_signature is enabled)'),
    signature_stamp: z.boolean().optional().describe('the uploaded stamp is displayed between the signatures (only present if show_signature is enabled)'),
    branding_line1: z.string().optional().describe('name of the organization (only present if show_custom_branding is enabled)'),
    branding_line2: z.string().optional().describe('second line of the branding (only present if show_custom_branding is enabled)'),
    branding_line3: z.string().optional().describe('third line of the branding (only present if show_custom_branding is enabled)'),
    branding_line4: z.string().optional().describe('fourth line of the branding (only present if show_custom_branding is enabled)'),
    branding_image: z.boolean().optional().describe('the uploaded logo is displayed (only present if show_custom_branding is enabled)'),
    branding_edubase: z.boolean().optional().describe('the EduBase logo is displayed (only present if show_custom_branding is enabled)'),
});
/* Journey status counts, returned by the journey overview for the whole journey and for each step */
const EXAM_JOURNEY_STATUS_OUTPUT_SCHEMA = z.object({
    active: z.number().int(),
    waiting: z.number().int(),
    error: z.number().int(),
    completed: z.number().int(),
    stopped: z.number().int(),
}).describe('number of users by their status (active: working on a step, waiting: waiting before they can continue, including the users waiting for an approval at a gate step, error: stuck on a step that cannot be completed, completed: finished the journey, stopped: stopped by an educator)');
/* Content of a journey step, keyed by its type */
const EXAM_JOURNEY_CONTENT_OUTPUT_SCHEMA = z.object({
    type: z.enum(['exam', 'class', 'quiz']),
    exam: z.string().optional(),
    class: z.string().optional(),
    quiz: z.string().optional(),
    id: z.string().nullable().optional().describe('external identifier'),
    title: z.string(),
});
/* Step (node) of a journey, returned by every /exam:journey endpoint listing steps */
const EXAM_JOURNEY_STEP_OUTPUT_SCHEMA = {
    step: z.string().describe('key of the step (node)'),
    marker: z.string().nullable().optional().describe('marker letter of the step (A, B, ..., Z, AA, ...), ordered by their position on the canvas'),
    type: z.string().nullable().describe('type of the step (start, exam, class, quiz, bundle, wait, gate, end)'),
    title: z.string().nullable().describe('title of the step (the title of its content, unless a custom label is set)'),
    content: EXAM_JOURNEY_CONTENT_OUTPUT_SCHEMA.nullable().describe('content of the step (the starting exam for the start step), keyed by its type, null if not selected, not available anymore or a bundle step'),
    contents: z.array(EXAM_JOURNEY_CONTENT_OUTPUT_SCHEMA).optional().describe('available contents (only present for bundle steps)'),
    outcome: z.string().optional().describe('outcome given by the step (only present for end steps)'),
};
/* Problems of a journey draft */
const EXAM_JOURNEY_ISSUES_OUTPUT_SCHEMA = z.array(z.object({
    level: z.enum(['error', 'warning']).describe('severity of the problem (error: blocks publishing, warning: informative only)'),
    code: z.string().describe('code of the problem'),
    node: z.string().nullable().optional().describe('key of the node with the problem'),
    output: z.string().nullable().optional().describe('output of the node with the problem'),
    message: z.string().describe('readable description of the problem'),
}));
/* Portable JSON format of a journey, returned by GET and PUT /exam:journey:graph (the format is left to the edubase-exam-journeys skill) */
const EXAM_JOURNEY_GRAPH_OUTPUT_SCHEMA = z.object({
    $schema: z.url(),
    schema: z.number().int(),
    exam: z.string(),
    journey: z.string(),
    active: z.boolean(),
    version: z.number().int(),
    published: z.string().nullable(),
    graph: z.enum(['draft', 'published']),
    unpublished_changes: z.boolean(),
    settings: z.record(z.string(), z.unknown()),
    nodes: z.array(z.record(z.string(), z.unknown())),
    areas: z.array(z.record(z.string(), z.unknown())).optional(),
    issues: EXAM_JOURNEY_ISSUES_OUTPUT_SCHEMA.optional(),
    publishable: z.boolean().optional(),
});
export const EDUBASE_API_TOOLS_EXAMS = [
    // GET /exams - List owned and managed exams
    {
        name: 'edubase_get_exams',
        description: "List owned and managed exams. Exams are the highest level in the EduBase Quiz hierarchy, built from Quiz sets.",
        inputSchema: z.object({
            search: z.string().optional().describe('search string to filter results'),
            active: z.boolean().nullable().optional().describe('optional filter to only include active exams (if true) or inactive exams (if false)'),
            limit: z.number().int().optional().describe('limit number of results (default: 16, maximum: 256)'),
            page: z.number().int().optional().describe('page number (default: 1), not used in search mode!'),
        }),
        outputSchema: z.object({
            exams: z.array(z.object({
                exam: z.string().describe('exam identification string'),
                id: z.string().nullable().optional().describe('external unique exam identifier (if set for the exam)'),
                title: z.string().describe('title of the exam'),
                active: z.boolean().describe('exam is active'),
            })),
        }),
    },
    // GET /exam - Get/check exam
    {
        name: 'edubase_get_exam',
        description: "Get the details of an exam: title, language, the Quiz set it uses, active state, status (INACTIVE, ACTIVE, PAUSED, REVIEW, EXPIRED), start and end times, deadline and Safe Exam Browser links. Use edubase_get_exam_settings for its settings.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            id: z.string().nullable().optional().describe('external unique exam identifier (if set for the exam)'),
            title: z.string().describe('title of the exam'),
            description: z.string().optional().describe('description of the exam (only present if set for the exam)'),
            language: z.string().describe('language of the exam'),
            quiz: z.string().describe('Quiz identification string. The Quiz set the exam is attached to'),
            active: z.boolean().describe('exam is active'),
            status: z.enum(['INACTIVE', 'ACTIVE', 'PAUSED', 'REVIEW', 'EXPIRED']).describe('exam status (INACTIVE, ACTIVE, PAUSED, REVIEW, EXPIRED)'),
            secure: z.boolean().describe('exam can only be started with the Safe Exam Browser'),
            start: z.string().describe('start date and time'),
            end: z.string().describe('end date and time'),
            deadline: z.string().nullable().optional().describe('latest date and time the exam can be started at (if set for the exam)'),
            seb_launch_url: z.url().optional().describe('Safe Exam Browser launch URL (only present if secure is true, secure login link for controllers)'),
            seb_config_url: z.url().optional().describe('Safe Exam Browser configuration file URL (only present if secure is true, secure login link for controllers)'),
        }),
    },
    // POST /exam - Create a new exam from an existing Quiz set
    {
        name: 'edubase_post_exam',
        description: "Create a new exam from an existing Quiz set. Exams are at the top level of the EduBase Quiz hierarchy and MUST be created from existing Quiz sets. They are time-constrained, secured assessment instances of Quiz sets.",
        inputSchema: z.object({
            language: z.string().optional().describe('desired exam language (default: language of the user)'),
            title: z.string().min(1).max(255).describe('title of the exam'),
            id: z.string().min(1).max(64).optional().describe('external unique exam identifier'),
            copy_settings: z.string().optional().describe('optional exam identification string to copy settings from (needs modify permission for it), its attached files, branding and learning materials are copied as well'),
            keep_certificate_settings: z.boolean().optional().describe('whether to keep certificate settings from the copied exam (default: false)'),
            type: z.enum(['exam', 'championship', 'homework', 'survey']).optional().describe('type of the exam, championship and survey need special privileges (default: exam)'),
            quiz: z.string().describe('the Quiz set (specified using the Quiz identification string) the exam is attached to'),
            organization: z.string().optional().describe('organization identification string to assign the exam to, only an organization of the API application owner can be used, always the organization of the user for organizational members'),
            start: z.string().describe('exam start time (in YYYY-MM-DD HH:ii:ss format)'),
            end: z.string().describe('exam end time (in YYYY-MM-DD HH:ii:ss format)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
    },
    // PATCH /exam - Update the details of an existing exam
    {
        name: 'edubase_patch_exam',
        description: "Update the details of an existing exam: title, external identifier, language, description, organization, start and end times, and deadline. The start time can only be changed until the first result arrives (except in the later rounds of an active exam), and the dates cannot be changed anymore once the exam has been closed for a year. Use edubase_post_exam_settings to change its settings.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            title: z.string().min(1).max(255).optional().describe('title of the exam'),
            id: z.string().max(64).optional().describe('external unique exam identifier, send an empty value to remove the current identifier'),
            language: z.string().optional().describe('language of the exam'),
            description: z.string().optional().describe('description of the exam, basic HTML formatting is kept and scripts are removed, send an empty value to remove the current description'),
            organization: z.string().optional().describe('organization identification string to move the exam to, only an organization of the API application owner can be used, only the owner of the exam (or an administrator) can change the organization, send "none" (or an empty value) to remove the exam from its current organization, always the organization of the user for organizational members'),
            start: z.string().optional().describe('exam start time (in YYYY-MM-DD HH:ii:ss format), can only be changed until the first result arrives'),
            end: z.string().optional().describe('exam end time (in YYYY-MM-DD HH:ii:ss format)'),
            deadline: z.string().optional().describe('latest date and time the exam can be started at (in YYYY-MM-DD HH:ii:ss format), should be within the exam period, send "none" (or an empty value) to remove the current deadline'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /exam - Remove/archive exam
    {
        name: 'edubase_delete_exam',
        description: "Delete an exam, or archive it when the user is not allowed to delete it. Confirm with the user first.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /exam:settings - Get the settings of an exam
    {
        name: 'edubase_get_exam_settings',
        description: "Get the settings of an exam. Surveys are never graded and their results cannot be viewed later, so the grading and the results viewing settings are not returned for them. The columns of the results export cannot be configured for surveys either, only the format and the ordering of the exported file.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            nonblocking: z.boolean().describe('exam accounts are exclusively assigned to the exam and cannot be assigned to other exams during the exam period'),
            pausable: z.boolean().describe('tests can be paused and continued later during the exam period'),
            questionless: z.boolean().describe('the test has no questions, the examinees complete it right away by starting it'),
            timelimit: z.number().int().nullable().describe('time limit of the whole test in seconds (as a number), null if the setting of the Quiz set is used, or 0 if there is no time limit'),
            roundtime: z.number().int().nullable().describe('time limit of a single question in seconds (as a number), TURNS/MINI Quiz sets only, null if the setting of the Quiz set is used, or 0 if there is no time limit'),
            freeze_round: z.boolean().describe('the current round of the exam is frozen, no new round can be started'),
            archive: z.boolean().describe('the users who already have a result can be archived'),
            grading: z.string().nullable().optional().describe('grading of the exam, the code of the grading preset in use, "custom" for a manually configured grading, or "none" when grading is disabled, null if the setting of the Quiz set is used (never returned for surveys)'),
            grading_threshold: z.number().optional().describe('threshold of the grading in percentage (only present if a threshold is configured for the exam)'),
            view_results: z.enum(['after', 'always', 'datetime', 'datetime_blind', 'manual', 'none']).optional().describe('when the examinees can see their results (after: right after the test is submitted, until the end of the exam, always: any time during the exam period, the examinees can log back in to see their results, datetime: after the test is submitted, and again from the start of the results viewing period, datetime_blind: only in the results viewing period, the solutions and the details of the evaluation are hidden right after the test, manual: only after the result is published separately, test by test, none: never), never returned for surveys'),
            view_results_start: z.string().nullable().optional().describe('start of the results viewing period (only present if view_results is datetime or datetime_blind)'),
            view_results_identifier: z.string().nullable().optional().describe('label of the custom user data field the examinees can look up their results with (only present if view_results is datetime or datetime_blind)'),
            results_url: z.url().optional().describe('URL where examinees can look up their own results with the identifier (only present if the identifier based results page is available)'),
            results_page: z.boolean().optional().describe('the examinees are redirected to the results page after the test'),
            hide_ingame_results: z.boolean().optional().describe('the results are hidden while the test is taken'),
            hide_points: z.boolean().optional().describe('the points are hidden during the test and on the results page'),
            hide_grade: z.boolean().optional().describe('the grade is hidden on the results page'),
            show_in_lasthour: z.boolean().optional().describe('the results are only shown in the last hour of the exam'),
            export_format: z.enum(['csv', 'xlsx']).describe('format of the exported results file (csv: semicolon separated values, xlsx: Excel 2007+ workbook)'),
            export_sort: z.enum(['default', 'name']).describe('ordering of the examinees in the exported results file (default: the same order they are listed in on the users page of the exam, name: by the name of the examinees)'),
            export_stats: z.boolean().optional().describe('the statistics of every question are exported (never returned for surveys)'),
            export_answers: z.boolean().optional().describe('the answers given by the examinees are exported (never returned for surveys)'),
            export_points: z.boolean().optional().describe('the points scored on every question are exported (never returned for surveys)'),
            export_extrapoints: z.boolean().optional().describe('the total extra points of the tests are exported (never returned for surveys)'),
            export_suspicion: z.boolean().optional().describe('the suspicious test taking indicator is exported, never exported when the Suspicion Score is disabled for the exam (never returned for surveys)'),
            export_finished_only: z.boolean().optional().describe('only the examinees who finished their test are exported (never returned for surveys)'),
            export_custom_fields: z.boolean().optional().describe('the user data fields filled in by the examinees are exported (see edubase_get_exam_fields), with export_journey, the fields aggregated by a journey (aggregate_fields) too, never returned for surveys'),
            export_skills: z.boolean().optional().describe('the skill results of the examinees are exported, only exported when the Quiz set of the exam has skills (never returned for surveys)'),
            export_gender: z.boolean().optional().describe('the gender of the registered examinees is exported (never returned for surveys)'),
            export_journey: z.boolean().optional().describe('the journey status of the examinees is exported, only exported when the exam starts a journey (see edubase_get_exam_journey), never returned for surveys'),
            export_attendance: z.boolean().optional().describe('the attendance of the examinees is exported, read only as the attendance is configured together with its source on the interface (never returned for surveys)'),
        }),
    },
    // POST /exam:settings - Change individual settings of an exam
    {
        name: 'edubase_post_exam_settings',
        description: "Change individual settings of an exam. The columns of the export (every setting from export_stats on) cannot be configured for surveys, only the export_format and the export_sort settings are available for them. The export_attendance setting is read only, the attendance is configured together with its source on the interface.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            nonblocking: z.boolean().optional().describe('exam accounts are exclusively assigned to the exam and cannot be assigned to other exams during the exam period, always true for homeworks and surveys, cannot be disabled when the exam already has results or when some tests are currently paused'),
            pausable: z.boolean().optional().describe('allow tests to be paused and continued later during the exam period, only available for non-blocking exams and always true for homeworks, cannot be disabled when some tests are currently paused, automatically disabled when nonblocking is disabled'),
            questionless: z.boolean().optional().describe('do not show the questions of the Quiz set, the examinees complete the test right away by starting it, cannot be changed anymore when the current round already has results, until a new round is started (see edubase_post_exam_round)'),
            timelimit: z.union([
                z.number().int().min(0),
                z.string().regex(/^(\d+|default)$/i),
            ]).optional().describe('time limit of the whole test in seconds, overriding the setting of the Quiz set. Accepts a number or a numeric string, 0 if there is no time limit, or "default" if the setting of the Quiz set should be used'),
            roundtime: z.union([
                z.number().int().min(0),
                z.string().regex(/^(\d+|default)$/i),
            ]).optional().describe('time limit of a single question in seconds, overriding the setting of the Quiz set, only available for TURNS/MINI Quiz sets or when the round time is forced in the settings of the exam. Accepts a number or a numeric string, 0 if there is no time limit, or "default" if the setting of the Quiz set should be used'),
            grading: z.string().optional().describe('grading of the exam, the code of a grading preset (see edubase_get_quiz_grading_presets), "none" to disable grading, or "default" to use the setting of the Quiz set, not available for surveys as they are never graded'),
            grading_threshold: z.number().min(0).max(100).optional().describe('threshold of the grading in percentage, between 0 and 100, only available for grading presets with a configurable threshold (of the go-nogo-custom type), can be changed without selecting the grading preset again'),
            freeze_round: z.boolean().optional().describe('freeze the current round of the exam, so the Quiz set cannot be replaced and no new round can be started, only available for the managers of the exam'),
            archive: z.boolean().optional().describe('allow archiving the users who already have a result, only available for the managers of the exam'),
            view_results: z.enum(['after', 'always', 'datetime', 'datetime_blind', 'manual', 'none']).optional().describe('when the examinees can see their results (after: right after the test is submitted, until the end of the exam, always: any time during the exam period, the examinees can log back in to see their results, datetime: after the test is submitted, and again from the start of the results viewing period, datetime_blind: only in the results viewing period, the solutions and the details of the evaluation are hidden right after the test, manual: only after the result is published separately, test by test, none: never), not available for surveys (default: after)'),
            view_results_start: z.string().optional().describe('start of the results viewing period (in YYYY-MM-DD HH:ii:ss format), only available with the datetime and datetime_blind types where it is mandatory, has to be between the start and the end of the exam, no further tests and no new rounds can be started once the period has begun'),
            view_results_identifier: z.string().optional().describe('label (or hash) of the unique free text custom user data field the examinees can look up their results with, only available with the datetime and datetime_blind types, the field has to be a unique free text (text, email or phone) custom field of the exam (see edubase_get_exam_fields), send "none" (or an empty value) to disable the identifier based results page'),
            results_page: z.boolean().optional().describe('redirect the examinees to the results page after the test, can only be disabled with the datetime_blind, manual and none types'),
            hide_ingame_results: z.boolean().optional().describe('hide the results while the test is taken'),
            hide_points: z.boolean().optional().describe('hide the points during the test and on the results page, disabling it disables hide_grade as well, always enabled with the none type'),
            hide_grade: z.boolean().optional().describe('hide the grade on the results page, can only be enabled together with hide_points, always enabled with the none type'),
            show_in_lasthour: z.boolean().optional().describe('only show the results in the last hour of the exam, only available with the after type'),
            export_format: z.enum(['csv', 'xlsx']).optional().describe('format of the exported results file (csv: semicolon separated values, xlsx: Excel 2007+ workbook), default: xlsx'),
            export_sort: z.enum(['default', 'name']).optional().describe('ordering of the examinees in the exported results file (default: the same order they are listed in on the users page of the exam, name: by the name of the examinees), default: default'),
            export_stats: z.boolean().optional().describe('export the statistics of every question, not available for surveys (default: false)'),
            export_answers: z.boolean().optional().describe('export the answers given by the examinees, not available for surveys (default: false)'),
            export_points: z.boolean().optional().describe('export the points scored on every question, not available for surveys (default: false)'),
            export_extrapoints: z.boolean().optional().describe('export the total extra points of the tests, not available for surveys (default: false)'),
            export_suspicion: z.boolean().optional().describe('export the suspicious test taking indicator, never exported when the Suspicion Score is disabled in the settings of the exam, not available for surveys (default: false)'),
            export_finished_only: z.boolean().optional().describe('only export the examinees who finished their test, not available for surveys (default: false)'),
            export_custom_fields: z.boolean().optional().describe('export the user data fields filled in by the examinees (see edubase_get_exam_fields), when the exam is part of a journey with aggregate_fields and export_journey is enabled, the fields of the other exams of the journey are exported too (fields with the same label share a column, with the value given last), not available for surveys (default: true)'),
            export_skills: z.boolean().optional().describe('export the skill results of the examinees, only exported when the Quiz set of the exam has skills, not available for surveys (default: true)'),
            export_gender: z.boolean().optional().describe('export the gender of the registered examinees, needs special privileges to enable, not available for surveys (default: false)'),
            export_journey: z.boolean().optional().describe('export the journey status of the examinees, only exported when the exam starts a journey (see edubase_get_exam_journey), not available for surveys (default: true)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            nonblocking: z.boolean().describe('exam accounts are exclusively assigned to the exam and cannot be assigned to other exams during the exam period'),
            pausable: z.boolean().describe('tests can be paused and continued later during the exam period'),
            questionless: z.boolean().describe('the test has no questions, the examinees complete it right away by starting it'),
            timelimit: z.number().int().nullable().describe('time limit of the whole test in seconds (as a number), null if the setting of the Quiz set is used, or 0 if there is no time limit'),
            roundtime: z.number().int().nullable().describe('time limit of a single question in seconds (as a number), TURNS/MINI Quiz sets only, null if the setting of the Quiz set is used, or 0 if there is no time limit'),
            freeze_round: z.boolean().describe('the current round of the exam is frozen, no new round can be started'),
            archive: z.boolean().describe('the users who already have a result can be archived'),
            grading: z.string().nullable().optional().describe('grading of the exam, the code of the grading preset in use, "custom" for a manually configured grading, or "none" when grading is disabled, null if the setting of the Quiz set is used (never returned for surveys)'),
            grading_threshold: z.number().optional().describe('threshold of the grading in percentage (only present if a threshold is configured for the exam)'),
            view_results: z.enum(['after', 'always', 'datetime', 'datetime_blind', 'manual', 'none']).optional().describe('when the examinees can see their results (after: right after the test is submitted, until the end of the exam, always: any time during the exam period, the examinees can log back in to see their results, datetime: after the test is submitted, and again from the start of the results viewing period, datetime_blind: only in the results viewing period, the solutions and the details of the evaluation are hidden right after the test, manual: only after the result is published separately, test by test, none: never), never returned for surveys'),
            view_results_start: z.string().nullable().optional().describe('start of the results viewing period (only present if view_results is datetime or datetime_blind)'),
            view_results_identifier: z.string().nullable().optional().describe('label of the custom user data field the examinees can look up their results with (only present if view_results is datetime or datetime_blind)'),
            results_url: z.url().optional().describe('URL where examinees can look up their own results with the identifier (only present if the identifier based results page is available)'),
            results_page: z.boolean().optional().describe('the examinees are redirected to the results page after the test'),
            hide_ingame_results: z.boolean().optional().describe('the results are hidden while the test is taken'),
            hide_points: z.boolean().optional().describe('the points are hidden during the test and on the results page'),
            hide_grade: z.boolean().optional().describe('the grade is hidden on the results page'),
            show_in_lasthour: z.boolean().optional().describe('the results are only shown in the last hour of the exam'),
            export_format: z.enum(['csv', 'xlsx']).describe('format of the exported results file (csv: semicolon separated values, xlsx: Excel 2007+ workbook)'),
            export_sort: z.enum(['default', 'name']).describe('ordering of the examinees in the exported results file (default: the same order they are listed in on the users page of the exam, name: by the name of the examinees)'),
            export_stats: z.boolean().optional().describe('the statistics of every question are exported (never returned for surveys)'),
            export_answers: z.boolean().optional().describe('the answers given by the examinees are exported (never returned for surveys)'),
            export_points: z.boolean().optional().describe('the points scored on every question are exported (never returned for surveys)'),
            export_extrapoints: z.boolean().optional().describe('the total extra points of the tests are exported (never returned for surveys)'),
            export_suspicion: z.boolean().optional().describe('the suspicious test taking indicator is exported, never exported when the Suspicion Score is disabled for the exam (never returned for surveys)'),
            export_finished_only: z.boolean().optional().describe('only the examinees who finished their test are exported (never returned for surveys)'),
            export_custom_fields: z.boolean().optional().describe('the user data fields filled in by the examinees are exported (see edubase_get_exam_fields), with export_journey, the fields aggregated by a journey (aggregate_fields) too, never returned for surveys'),
            export_skills: z.boolean().optional().describe('the skill results of the examinees are exported, only exported when the Quiz set of the exam has skills (never returned for surveys)'),
            export_gender: z.boolean().optional().describe('the gender of the registered examinees is exported (never returned for surveys)'),
            export_journey: z.boolean().optional().describe('the journey status of the examinees is exported, only exported when the exam starts a journey (see edubase_get_exam_journey), never returned for surveys'),
            export_attendance: z.boolean().optional().describe('the attendance of the examinees is exported, read only as the attendance is configured together with its source on the interface (never returned for surveys)'),
        }),
    },
    // PUT /exam:settings - Replace the complete configuration of an exam with the configuration of another exam
    {
        name: 'edubase_put_exam_settings',
        description: "Replace the complete configuration of an exam with the configuration of another exam. Exam specific data and state (automatic account generation, rounds, notifications, login settings and previously used patterns) is never copied. Branding, and the attached learning materials (course, SCORM package and video) of the target exam are kept as well. The questionless setting is not copied to surveys, and it is kept unchanged while the current round of the target exam already has results.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the target exam)'),
            source: z.string().describe('exam identification string to copy the settings from, must be different from the target exam'),
            keep_certificate_settings: z.boolean().optional().describe('whether to copy the certificate settings as well (default: false)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            source: z.string().describe('exam identification string the settings were copied from'),
        }),
    },
    // PATCH /exam:settings - Copy only those settings that are not configured yet in the target exam
    {
        name: 'edubase_patch_exam_settings',
        description: "Copy only those settings from another exam that are not configured yet in the target exam. The nonblocking and pausable settings are only copied by edubase_put_exam_settings.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the target exam)'),
            source: z.string().describe('exam identification string to copy the settings from, must be different from the target exam'),
            keep_certificate_settings: z.boolean().optional().describe('whether to copy the certificate settings as well (default: false)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            source: z.string().describe('exam identification string the settings were copied from'),
        }),
    },
    // GET /exam:autologin - Get the automatic login configuration of an exam
    {
        name: 'edubase_get_exam_autologin',
        description: "Get the automatic login configuration of an exam: whether it is enabled, the PIN code, the login and results links, and automatic account/join settings.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            autologin: z.boolean().describe('automatic login is enabled'),
            pin: z.string().nullable().optional().describe('PIN code of the exam (only present if autologin is true and a PIN code is set)'),
            url: z.url().optional().describe('login URL, the shortlink or the Safe Exam Browser launch URL if configured (only present if autologin is true)'),
            secure: z.boolean().optional().describe('login URL holds a random string, no PIN (only present if autologin is true)'),
            results_url: z.url().optional().describe('URL where examinees look up their results (only present if autologin is true and results can be viewed with an identifier)'),
            autoadd: z.boolean().optional().describe('new exam accounts are generated on demand (only present if autologin is true)'),
            autojoin: z.boolean().optional().describe('already registered users can join the exam automatically (only present if autologin is true)'),
            autojoin_limited: z.boolean().optional().describe('automatic joining is limited to the assigned users (only present if autojoin is true)'),
        }),
    },
    // POST /exam:autologin - Enable or reconfigure automatic login for an exam
    {
        name: 'edubase_post_exam_autologin',
        description: "Enable or reconfigure automatic login for an exam, optionally with a shortlink or a secure link. Returns the same as edubase_get_exam_autologin. Not available for homeworks, and exam accounts have to be generated for the exam first (see edubase_post_exam_users_generate). Disable it with edubase_delete_exam_autologin.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            se: z.string().optional().describe('shortlink for the login URL, at least 3 characters (a + sign is prepended), empty to remove it, needs the shortlink feature, not for Safe Exam Browser exams'),
            autoadd: z.boolean().optional().describe('generate new exam accounts automatically on demand, needs special privileges to set!'),
            autojoin: z.boolean().optional().describe('allow already registered users to join the exam automatically, needs special privileges to set!'),
            autojoin_limited: z.boolean().optional().describe('limit automatic joining to the users assigned to the exam, only used when autojoin is set to true in the same call, needs special privileges to set! (default: false)'),
            secure: z.boolean().optional().describe('optional, use a login link with a random string, removes the PIN code (default: current setting)'),
            secure_renew: z.boolean().optional().describe('optional, new random string for the secure link (default: false)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            autologin: z.boolean().describe('automatic login is enabled'),
            pin: z.string().nullable().optional().describe('PIN code of the exam (only present if autologin is true and a PIN code is set)'),
            url: z.url().optional().describe('login URL, the shortlink or the Safe Exam Browser launch URL if configured (only present if autologin is true)'),
            secure: z.boolean().optional().describe('login URL holds a random string, no PIN (only present if autologin is true)'),
            results_url: z.url().optional().describe('URL where examinees look up their results (only present if autologin is true and results can be viewed with an identifier)'),
            autoadd: z.boolean().optional().describe('new exam accounts are generated on demand (only present if autologin is true)'),
            autojoin: z.boolean().optional().describe('already registered users can join the exam automatically (only present if autologin is true)'),
            autojoin_limited: z.boolean().optional().describe('automatic joining is limited to the assigned users (only present if autojoin is true)'),
        }),
    },
    // DELETE /exam:autologin - Disable automatic login for an exam
    {
        name: 'edubase_delete_exam_autologin',
        description: "Disable automatic login for an exam. The PIN code, shortlink and secure link are removed as well.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // POST /exam:users:generate - Generate exam accounts from patterns and assign them to an exam
    {
        name: 'edubase_post_exam_users_generate',
        description: "Generate exam accounts from patterns and assign them to an exam. The following placeholders can be used in the patterns: {index} (the index of the generated account), {random:N} (a random alphanumeric string of N characters, unambiguous characters only in passwords), {number:N} (a random numeric string of N characters), {name} and {Name} (the name of the account, only when names is specified, as given and capitalized) and {username} (the generated username, in the name pattern only). Patterns are stored with the exam and reused as defaults for the next call. Accounts with an already existing username are reused (and restored if archived).",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            username: z.string().min(1).max(64).optional().describe('username pattern, defaults to the pattern used previously for this exam, mandatory if the exam has no previously used pattern'),
            password: z.string().min(1).max(64).optional().describe('password pattern, defaults to the pattern used previously for this exam, mandatory if the exam has no previously used pattern'),
            name: z.string().min(1).max(128).optional().describe('full name pattern, defaults to the pattern used previously for this exam, mandatory if the exam has no previously used pattern'),
            names: z.union([
                z.array(z.string()),
                z.string(),
            ]).optional().describe('list of names to generate the accounts for, either a list or a comma or newline separated string, the number of accounts generated is the number of names specified and count is ignored'),
            emails: z.union([
                z.array(z.string()),
                z.string(),
            ]).optional().describe('list of email addresses for the generated accounts, either a list or a comma or newline separated string, only used together with names and the number of items must match the number of names, invalid addresses are replaced with a generated one'),
            count: z.number().int().optional().describe('number of accounts to generate, between 1 and 500, ignored when names is specified (default: 1)'),
            start: z.number().int().optional().describe('index to start the generation at, the last generated index cannot exceed 5000 (default: the index after the previously generated accounts, 1 for the first call)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            users: z.array(z.object({
                user: z.string().describe('user identification string'),
                username: z.string().describe('username of the generated account'),
                name: z.string().describe('full name of the generated account'),
                password: z.string().nullable().describe('password of the generated account (if available)'),
            })),
            failed: z.array(z.string()).optional().describe('usernames of the accounts that could not be created (only present if there are any)'),
            duplicate: z.array(z.string()).optional().describe('usernames that were skipped because the same account was being generated by a parallel request at the same time (only present if there are any)'),
        }),
    },
    // GET /exam:fields - Get the user data fields of an exam
    {
        name: 'edubase_get_exam_fields',
        description: "Get the user data fields of an exam. These are the built-in name, email address and phone number fields, and the custom fields the examinees fill in before they start their test.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            name: z.union([
                z.boolean(),
                z.string(),
            ]).describe('the full name of the examinee is requested (false: the field is not used, the names of generated examinees can still come from a custom text field, true: the field is used with its default label, otherwise the custom label of the field)'),
            email: z.union([
                z.boolean(),
                z.string(),
            ]).describe('the email address of the examinee is requested (false: the field is not used, true: the field is used with its default label, otherwise the custom label of the field)'),
            phone: z.union([
                z.boolean(),
                z.string(),
            ]).describe('the phone number of the examinee is requested (false: the field is not used, true: the field is used with its default label, otherwise the custom label of the field)'),
            fields: z.array(z.object({
                label: z.string().describe('label of the field, shown to the examinee'),
                type: z.string().optional().describe('type of the field (default: text)'),
                required: z.boolean().optional().describe('the field has to be filled in (default: true)'),
                description: z.string().optional().describe('description shown under the field (if set)'),
                icon: z.string().optional().describe('Font Awesome icon class name of the field (if set)'),
                options: z.array(z.string()).optional().describe('the selectable options (select fields only)'),
                filtering: z.record(z.string(), z.string()).optional().describe('short labels the examinees are grouped and filtered with in the exam manager and the reports, keyed by option (select fields only, if set)'),
                filter: z.boolean().optional().describe('the examinees can be filtered by the field on the users list and in the reports (if set)'),
                from: z.number().optional().describe('lowest selectable value (from-to fields only)'),
                to: z.number().optional().describe('highest selectable value (from-to fields only)'),
                step: z.number().optional().describe('difference between the selectable values (from-to fields only, if set)'),
                default: z.union([z.number(), z.string()]).optional().describe('preselected value (select, from-to, yes-no fields, if set)'),
                minlength: z.number().int().optional().describe('minimum length of the value (free text fields only, if set)'),
                maxlength: z.number().int().optional().describe('maximum length of the value (free text fields only, if set)'),
                pattern: z.string().optional().describe('regular expression the value has to match (free text fields only, if set)'),
                unique: z.boolean().optional().describe('the value has to be unique within the exam (free text fields only, if set)'),
            })).describe('the custom fields of the exam'),
        }),
    },
    // POST /exam:fields - Change the built-in user data fields of an exam, and replace the complete list of its custom fields
    {
        name: 'edubase_post_exam_fields',
        description: "Change the built-in user data fields of an exam, and replace the complete list of its custom fields. The list cannot be empty, remove every custom field with edubase_delete_exam_fields. The view_results_identifier setting of the exam is cleared when the selected custom field is not a unique free text field anymore. Taking the names of generated examinees from a custom field (set on the interface) is turned off when that field is removed or is not a text field anymore.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            name: z.union([
                z.boolean(),
                z.string().min(1).max(255),
            ]).optional().describe('request the full name of the examinee (true: use the field with its default label, false: do not use the field but keep its other settings, any other value is used as the label of the field), enabling it turns off taking the names from a custom text field'),
            email: z.union([
                z.boolean(),
                z.string().min(1).max(255),
            ]).optional().describe('request the email address of the examinee (true: use the field with its default label, false: do not use the field but keep its other settings, any other value is used as the label of the field)'),
            phone: z.union([
                z.boolean(),
                z.string().min(1).max(255),
            ]).optional().describe('request the phone number of the examinee (true: use the field with its default label, false: do not use the field but keep its other settings, any other value is used as the label of the field)'),
            fields: z.array(z.object({
                label: z.string().describe('label of the field, shown to the examinee, the label identifies the field so it has to be unique within the exam, the settings of the previous field with the same label are used as the defaults'),
                type: z.enum(['text', 'email', 'phone', 'select', 'number', 'from-to', 'yes-no', 'yes', 'no', 'true-false', 'gender']).optional().describe('type of the field (text: free text, email: email address, phone: phone number, select: one of the given options, number: number, from-to: number selected from a range, yes-no: yes or no, yes: yes only and the examinee has to accept it, no: no only, true-false: true or false, gender: male, female or other), default: text'),
                required: z.boolean().optional().describe('the field has to be filled in (default: true)'),
                description: z.string().optional().describe('description shown under the field'),
                icon: z.string().optional().describe('Font Awesome icon class name of the field, in fa-{style} fa-{name} format where style is solid, regular, light, thin or brands (example: fa-regular fa-id-card)'),
                options: z.array(z.string()).optional().describe('the selectable options, mandatory for select fields, empty options are dropped'),
                filtering: z.record(z.string(), z.string()).optional().describe('short labels the examinees are grouped and filtered with in the exam manager and the reports, keyed by option, only used for select fields and only the options of the field can be used as keys, the previously stored labels are kept when it is not specified'),
                filter: z.boolean().optional().describe('allow filtering the examinees by the field on the users list and in the reports, only used for number, from-to, date, datetime (by a range), select, yes-no, yes, no, true-false and gender (by value) fields (default: false)'),
                from: z.number().optional().describe('lowest selectable value, mandatory for from-to fields, has to be lower than to'),
                to: z.number().optional().describe('highest selectable value, mandatory for from-to fields'),
                step: z.number().optional().describe('difference between the selectable values, only used for from-to fields and it cannot be 0'),
                default: z.union([z.number(), z.string()]).optional().describe('preselected value: option position from 1 (select), a listed value (from-to), yes/no (yes-no)'),
                minlength: z.number().int().min(1).max(255).optional().describe('minimum length of the value, between 1 and 255, only used for the free text (text, email and phone) fields'),
                maxlength: z.number().int().min(1).max(255).optional().describe('maximum length of the value, between 1 and 255, only used for the free text (text, email and phone) fields'),
                pattern: z.string().min(1).max(255).optional().describe('regular expression the value has to match, only used for the free text (text, email and phone) fields, has to be a valid expression and it is matched against the whole value, needs special privileges to set and the previously stored pattern is kept for everyone else'),
                unique: z.boolean().optional().describe('require the value to be unique within the exam, only used for the free text (text, email and phone) fields (default: false)'),
            })).min(1).optional().describe('the custom fields of the exam, in the order they are shown to the examinee, the submitted list replaces the current one so send every custom field that should be kept, use edubase_delete_exam_fields to remove every custom field'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            name: z.union([
                z.boolean(),
                z.string(),
            ]).describe('the full name of the examinee is requested (false: the field is not used, the names of generated examinees can still come from a custom text field, true: the field is used with its default label, otherwise the custom label of the field)'),
            email: z.union([
                z.boolean(),
                z.string(),
            ]).describe('the email address of the examinee is requested (false: the field is not used, true: the field is used with its default label, otherwise the custom label of the field)'),
            phone: z.union([
                z.boolean(),
                z.string(),
            ]).describe('the phone number of the examinee is requested (false: the field is not used, true: the field is used with its default label, otherwise the custom label of the field)'),
            fields: z.array(z.object({
                label: z.string().describe('label of the field, shown to the examinee'),
                type: z.string().optional().describe('type of the field (default: text)'),
                required: z.boolean().optional().describe('the field has to be filled in (default: true)'),
                description: z.string().optional().describe('description shown under the field (if set)'),
                icon: z.string().optional().describe('Font Awesome icon class name of the field (if set)'),
                options: z.array(z.string()).optional().describe('the selectable options (select fields only)'),
                filtering: z.record(z.string(), z.string()).optional().describe('short labels the examinees are grouped and filtered with in the exam manager and the reports, keyed by option (select fields only, if set)'),
                filter: z.boolean().optional().describe('the examinees can be filtered by the field on the users list and in the reports (if set)'),
                from: z.number().optional().describe('lowest selectable value (from-to fields only)'),
                to: z.number().optional().describe('highest selectable value (from-to fields only)'),
                step: z.number().optional().describe('difference between the selectable values (from-to fields only, if set)'),
                default: z.union([z.number(), z.string()]).optional().describe('preselected value (select, from-to, yes-no fields, if set)'),
                minlength: z.number().int().optional().describe('minimum length of the value (free text fields only, if set)'),
                maxlength: z.number().int().optional().describe('maximum length of the value (free text fields only, if set)'),
                pattern: z.string().optional().describe('regular expression the value has to match (free text fields only, if set)'),
                unique: z.boolean().optional().describe('the value has to be unique within the exam (free text fields only, if set)'),
            })).describe('the custom fields of the exam'),
        }),
    },
    // DELETE /exam:fields - Remove every custom field of an exam
    {
        name: 'edubase_delete_exam_fields',
        description: "Remove every custom field of an exam. The built-in name, email address and phone number fields are kept, use edubase_post_exam_fields to turn those off. The values the examinees already entered are kept, but they are not shown anymore. The view_results_identifier setting of the exam is cleared as well.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /exam:status - Get the status of an exam
    {
        name: 'edubase_get_exam_status',
        description: "Get the status of an exam, showing whether new tests can be started.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            active: z.boolean().describe('exam is active'),
            status: z.boolean().describe('new tests can be started'),
            modified: z.string().nullable().describe('date and time the status was changed at'),
            scheduled: z.string().nullable().describe('date and time starting new tests is automatically disabled at'),
        }),
    },
    // POST /exam:status - Enable or disable starting new tests on an exam
    {
        name: 'edubase_post_exam_status',
        description: "Enable or disable starting new tests on an exam. The exam itself stays active, only the start of further tests is controlled. The status can only be changed while the exam is active and has not closed yet. New tests cannot be started in the results viewing period. Disabling new tests also cancels the scheduled automatic disabling of the exam.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            status: z.boolean().describe('allow new tests to be started'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            active: z.boolean().describe('exam is active'),
            status: z.boolean().describe('new tests can be started'),
            modified: z.string().nullable().describe('date and time the status was changed at'),
            scheduled: z.string().nullable().describe('date and time starting new tests is automatically disabled at'),
        }),
    },
    // GET /exam:round - Get the current round of an exam
    {
        name: 'edubase_get_exam_round',
        description: "Get the current round of an exam: its index, start time, whether it already has results and whether it is frozen. Needs manager permission for the exam. Start a new round with edubase_post_exam_round.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            round: z.number().int().describe('index of the current round'),
            started: z.string().nullable().describe('date and time the current round was started at'),
            results: z.boolean().describe('the current round already has results'),
            frozen: z.boolean().describe('the current round is frozen, no new round can be started'),
        }),
    },
    // POST /exam:round - Start a new round of the exam
    {
        name: 'edubase_post_exam_round',
        description: "Start a new round of the exam. The running tests are closed, the results of the previous round are detached from the exam accounts and the generated accounts are reset, so the exam can be taken again by another group of examinees. A new round cannot be started when the exam is locked, archived, the current round is frozen (see the freeze_round setting of edubase_post_exam_settings), or the results viewing period of the exam has already begun (see the view_results_start setting of edubase_post_exam_settings).",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            force: z.boolean().optional().describe('start a new round even if the current one has no results yet, without it such a round is not restarted (default: false)'),
            notify: z.boolean().optional().describe('notify the assigned users about the exam (default: false)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            round: z.number().int().describe('index of the current round'),
            started: z.string().nullable().describe('date and time the current round was started at'),
            results: z.boolean().describe('the current round already has results'),
            frozen: z.boolean().describe('the current round is frozen, no new round can be started'),
        }),
    },
    // GET /exam:certificates - Get the certificate settings of an exam
    {
        name: 'edubase_get_exam_certificates',
        description: "Get the certificate settings of an exam. Certificates are only issued for the successful results, so they need a grading that decides whether the test was successful (see the certificates flag in edubase_get_quiz_grading_presets). Only the state of the certificates is returned when they are not enabled for the exam. When the certificates are configured by a preset, the settings of the preset are merged into the returned configuration. The certificates issued for the individual results can be looked up with edubase_get_exam_certificates_user.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: EXAM_CERTIFICATES_OUTPUT_SCHEMA,
    },
    // POST /exam:certificates - Change individual certificate settings of an exam
    {
        name: 'edubase_post_exam_certificates',
        description: "Change individual certificate settings of an exam. Every setting other than enabled requires the certificates to be enabled for the exam, and the items displayed on the certificates have to be switched on before their own settings can be configured (for example show_serial before the serial_ settings). The certificates configured by a preset can only be replaced completely, see edubase_put_exam_certificates. The settings cannot be changed while the exam is locked.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            enabled: z.boolean().optional().describe('issue certificates for the exam, needs the certificate feature to be enabled for the user, not available for surveys, and needs a grading that decides whether the test was successful (see the certificates flag in edubase_get_quiz_grading_presets), the configuration is kept when the certificates are disabled'),
            supervisors_only: z.boolean().optional().describe('only allow the supervisors to issue the certificates, so the examinees cannot get their own ones'),
            email_send: z.boolean().optional().describe('send the certificates to the examinees in email automatically (registered users at their account address), needs the email sending features on the instance like every email_ setting, which are kept when it is turned off'),
            email_cc: z.array(z.string()).max(10).optional().describe('addresses getting a copy of the certificate emails, empty list removes all'),
            email_subject: z.string().max(120).optional().describe('custom subject of the certificate emails, {name} and {exam} are replaced, empty for the default'),
            email_text: z.string().max(1280).optional().describe('custom text of the certificate emails with basic formatting, {name} and {exam} are replaced, empty for the default'),
            language: z.string().optional().describe('language of the certificates, only the languages EduBase is translated to are available (default: language of the exam)'),
            title: z.string().min(1).max(80).optional().describe('title of the certificates, certificates are only issued once they have a title'),
            text1: z.string().max(320).optional().describe('text displayed under the data of the examinee, the multi line texts (text1, text2 and notes) support basic formatting (bold, italic, underline, subscript, superscript) and line breaks'),
            text2: z.string().max(1280).optional().describe('text displayed under the results, above the date of the test'),
            text_date: z.string().max(80).optional().describe('text displayed before the date of the test'),
            notes: z.string().max(320).optional().describe('notes displayed at the bottom of the certificates'),
            show_result: z.boolean().optional().describe('display the result of the test'),
            show_serial: z.boolean().optional().describe('give a serial number to the certificates'),
            show_birthdate_birthplace: z.boolean().optional().describe('display the birth date and the birth place of the examinee'),
            show_custom: z.boolean().optional().describe('display custom user data'),
            show_expiration: z.boolean().optional().describe('expire the certificates and display their validity'),
            show_signature: z.boolean().optional().describe('display signatures'),
            show_custom_branding: z.boolean().optional().describe('display custom branding (logo and organization name)'),
            hide_timezone: z.boolean().optional().describe('hide the timezone information'),
            download_automatically: z.boolean().optional().describe('download the certificate automatically when the examinee opens the results page'),
            grading_threshold: z.union([
                z.number().min(0).max(100),
                z.string().regex(/^(\d+(\.\d+)?|default)$/i),
            ]).optional().describe('threshold of the certificates in percentage, overriding the threshold of the grading, certificates are only issued above it. Accepts a number or a numeric string greater than 0 and at most 100, or "default" if the threshold of the grading should be used'),
            timezone: z.string().optional().describe('timezone of the dates on the certificates, or "default" if the timezone of the exam should be used'),
            custom_fields: z.array(z.string()).optional().describe('custom user data to display as extra data, requires show_custom, at most three fields can be displayed, the custom user data fields of the exam are identified by their label (see edubase_get_exam_fields), the data fields of the user accounts by their customer_ prefixed name, send an empty list to remove every field'),
            custom_user_fields: z.array(z.string()).optional().describe('custom user data to display together with the data of the examinee, the same way as with custom_fields'),
            result_format: z.enum(['points-percent-time', 'points-percent', 'points', 'percent']).optional().describe('format of the displayed result, requires show_result (points-percent-time: points, result in percentage and the time spent with the test, points-percent: points and result in percentage, points: points only, percent: result in percentage only), default: points-percent-time'),
            serial_format: z.enum(['prefix-year-index', 'prefix-date-index', 'prefix-index']).optional().describe('format of the serial numbers, requires show_serial and it is mandatory when the serial numbers are configured for the first time (prefix-year-index: prefix, the year of the test and the index, prefix-date-index: prefix, the date of the test and the index, prefix-index: prefix and index, written together), none of the serial_ settings can be changed anymore once a certificate is issued for the exam'),
            serial_separator: z.enum(['/', '-', '']).optional().describe('separator between the parts of the serial numbers, requires show_serial, always empty with the prefix-index format (default: /)'),
            serial_prefix: z.string().max(16).optional().describe('prefix of the serial numbers, requires show_serial, the serial numbers are only unique within the exam, so a unique prefix is recommended'),
            serial_index_digits: z.number().int().min(1).max(16).optional().describe('minimum length of the index in the serial numbers, between 1 and 16, requires show_serial (default: 4)'),
            expiration: z.number().int().min(0).max(9999).optional().describe('validity period of the certificates in days, between 0 and 9999, requires show_expiration and it is mandatory when the expiration is configured for the first time'),
            renew: z.union([
                z.boolean(),
                z.number().int(),
            ]).optional().describe('whether the certificates can be renewed, requires show_expiration (false: the certificates cannot be renewed, true: the certificates can be renewed any time, number: the number of days the renewal is available from, relative to the expiry, 0 is the day of the expiry, negative values open the renewal before it, at most the validity period earlier), default: false'),
            manual_renewal: z.boolean().optional().describe('the renewal has to be approved by a supervisor, requires renew'),
            automatic_renewal_approval: z.boolean().optional().describe('approve the renewal automatically, but keep it revocable, requires renew and enables manual_renewal as well'),
            expiration_notification_emails: z.array(z.string()).optional().describe('email addresses to notify about the expiring certificates, requires show_expiration, the examinees of the exam are notified automatically about their renewable certificates, these notifications are sent to the specified addresses only, send an empty list to remove every address'),
            signature_user: z.boolean().optional().describe('display a signature line for the examinee, requires show_signature'),
            signature_left: z.boolean().optional().describe('display the signature of the first organizer, requires show_signature, the lines of the signature are kept when it is disabled'),
            signature_left_line1: z.string().min(1).max(40).optional().describe('name of the first organizer, mandatory when the signature is displayed'),
            signature_left_line2: z.string().max(50).optional().describe('second line of the first signature'),
            signature_left_line3: z.string().max(50).optional().describe('third line of the first signature'),
            signature_left_line4: z.string().max(50).optional().describe('fourth line of the first signature'),
            signature_left_image: z.union([
                z.boolean(),
                z.string(),
            ]).optional().describe('image of the first signature, a new image replaces the current one: a URL, base64-encoded data (optionally as a data URL), or the identifier of an image uploaded to the filebin (supported formats: JPEG, WebP, PNG), the white background of the signatures and the stamp is removed automatically, but transparent PNG images are recommended (true: display the image that is already uploaded, false: keep the uploaded image, but do not display it)'),
            signature_right: z.boolean().optional().describe('display the signature of the second organizer, the same way as with signature_left'),
            signature_right_line1: z.string().min(1).max(40).optional().describe('name of the second organizer, mandatory when the signature is displayed'),
            signature_right_line2: z.string().max(50).optional().describe('second line of the second signature'),
            signature_right_line3: z.string().max(50).optional().describe('third line of the second signature'),
            signature_right_line4: z.string().max(50).optional().describe('fourth line of the second signature'),
            signature_right_image: z.union([
                z.boolean(),
                z.string(),
            ]).optional().describe('image of the second signature, the same way as with signature_left_image'),
            signature_stamp: z.union([
                z.boolean(),
                z.string(),
            ]).optional().describe('stamp displayed between the signatures, the same way as with signature_left_image'),
            branding_line1: z.string().min(1).max(80).optional().describe('name of the organization, requires show_custom_branding and it is mandatory when the branding is displayed'),
            branding_line2: z.string().max(80).optional().describe('second line of the branding'),
            branding_line3: z.string().max(80).optional().describe('third line of the branding'),
            branding_line4: z.string().max(80).optional().describe('fourth line of the branding'),
            branding_image: z.union([
                z.boolean(),
                z.string(),
            ]).optional().describe('logo of the branding, the same way as with signature_left_image'),
            branding_edubase: z.boolean().optional().describe('display the EduBase logo, it can only be removed with the matching feature enabled'),
        }),
        outputSchema: EXAM_CERTIFICATES_OUTPUT_SCHEMA,
    },
    // PUT /exam:certificates - Replace the complete certificate configuration of an exam
    {
        name: 'edubase_put_exam_certificates',
        description: "Replace the complete certificate configuration of an exam with a preset or with the configuration of another exam. The supervisors_only and email_ settings of the exam are kept. The certificates have to be enabled for the exam, and its settings cannot be changed while it is locked. Exactly one of preset and source has to be given.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the target exam)'),
            preset: z.string().optional().describe('certificate preset identification string (see edubase_get_exam_certificates_presets), the settings of the preset are applied to the exam, and they are kept up to date with the preset, only the public and own presets and the presets of the organization of the exam can be used'),
            source: z.string().optional().describe('exam identification string to copy the certificate configuration from (needs modify permission for it), must be different from the target exam, and its certificates have to be configured manually (not by a preset), the images (signatures, stamp and logo) are copied as well'),
        }),
        outputSchema: EXAM_CERTIFICATES_OUTPUT_SCHEMA,
    },
    // DELETE /exam:certificates - Stop issuing certificates for an exam
    {
        name: 'edubase_delete_exam_certificates',
        description: "Stop issuing certificates for an exam. The configuration itself is kept, so the certificates can be enabled again later with edubase_post_exam_certificates. The already issued certificates are not revoked. The settings cannot be changed while the exam is locked.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: EXAM_CERTIFICATES_OUTPUT_SCHEMA,
    },
    // GET /exam:certificates:presets - List the certificate presets that can be used on exams
    {
        name: 'edubase_get_exam_certificates_presets',
        description: "List the certificate presets that can be used on exams. The public presets, the owned presets and the presets of the organizations of the user are returned.",
        inputSchema: z.object({
            exam: z.string().optional().describe('exam identification string, only the presets that can be used on this exam are listed, the language of the exam is used for the ordering of the presets'),
            language: z.string().optional().describe('optional language to filter the results with'),
        }),
        outputSchema: z.object({
            exam: z.string().optional().describe('exam identification string (only present if an exam is specified)'),
            presets: z.array(z.object({
                preset: z.string().describe('certificate preset identification string'),
                title: z.string().describe('title of the certificate preset'),
                language: z.string().describe('language of the certificate preset'),
                public: z.boolean().describe('the preset is a public preset available for everyone'),
                own: z.boolean().describe('the preset is a custom preset owned by the user'),
                organization: z.string().nullable().describe('organization identification string of the preset, null if the preset is not bound to an organization'),
                current: z.boolean().describe('the certificates of the exam are configured by this preset'),
            })),
        }),
    },
    // GET /exam:skills - Get skills defined in the Quiz set used by an exam
    {
        name: 'edubase_get_exam_skills',
        description: "Get the skills defined in the Quiz set used by an exam, with the identifier, title and description of each skill.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            skills: z.array(z.object({
                identifier: z.string().describe('skill identifier'),
                title: z.string().describe('title of the skill'),
                description: z.string().optional().describe('skill description (if set)'),
            })),
        }),
    },
    // GET /exam:branding - Get exam branding configuration
    {
        name: 'edubase_get_exam_branding',
        description: "Get the branding of an exam: whether it is enabled, the type of the branding image (logo or cover) and the branding color.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            enabled: z.boolean().describe('whether branding is configured and enabled'),
            type: z.enum(['foreground', 'background']).optional().describe('type of branding image (foreground: image is used as a logo, background: image is used as a cover), only present if branding is enabled'),
            color: z.string().optional().describe('branding color, only present if branding is enabled'),
        }),
    },
    // POST /exam:branding - Configure or update exam branding
    {
        name: 'edubase_post_exam_branding',
        description: "Configure or update the branding of an exam with an image (used as a logo or as a cover) and a color.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            type: z.enum(['foreground', 'background']).optional().describe('branding image type (foreground: image is used as a logo, background: image is used as a cover), default: foreground'),
            image: z.string().describe('branding image, a URL, base64-encoded data (optionally as a data URL), or the identifier of an image uploaded to the filebin, supported formats: PNG, JPEG, WebP, at least 1200x400 pixels'),
            color: z.enum(['branding', 'red', 'blue', 'yellow', 'green', 'purple', 'gray']).describe('branding color'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /exam:branding - Remove branding from an exam
    {
        name: 'edubase_delete_exam_branding',
        description: "Remove the branding image and color from an exam.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /exam:users - List all users on an exam
    {
        name: 'edubase_get_exam_users',
        description: "List the users assigned to an exam, with their names. Assign users with edubase_post_exam_users.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
        }),
        outputSchema: z.object({
            users: z.array(z.object({
                user: z.string().describe('user identification string'),
                name: z.string().describe('name of the examinee'),
            })),
        }),
    },
    // POST /exam:users - Assign user(s) to an exam
    {
        name: 'edubase_post_exam_users',
        description: "Assign existing users to an exam by their user identification strings. They are notified about the exam if new tests can be started on it (not for homeworks). Use edubase_post_exam_users_generate to create new exam accounts instead.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            users: z.string().describe('comma or space separated list of user identification strings, unknown ones are ignored (at least one has to be valid)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /exam:users - Remove user(s) from an exam
    {
        name: 'edubase_delete_exam_users',
        description: "Remove users from an exam by their user identification strings.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            users: z.string().describe('comma or space separated list of user identification strings, unknown ones are ignored (at least one has to be valid)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /exam:journey - Get the status of the journey started by an exam
    {
        name: 'edubase_get_exam_journey',
        description: "Get the status of the journey started by an exam: the number of users at the steps, their statuses, and the outcomes of the finished journeys. Exam journeys chain exams, classes and Quiz sets into a learning path with decisions, starting when the users start the exam. Only the visible organizational members are counted. Use edubase_get_exam_journey_user for a single user and edubase_get_exam_journey_graph for the structure.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the starting exam)'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            journey: z.string().describe('title of the journey (the title of the exam, unless a custom title is set)'),
            active: z.boolean().describe('the journey is enabled, users enter it when they start the exam'),
            published: z.string().nullable().describe('date and time the journey was last published at, null if not published yet'),
            users: z.number().int().describe('number of users on the journey'),
            status: EXAM_JOURNEY_STATUS_OUTPUT_SCHEMA,
            outcomes: z.array(z.object({
                outcome: z.string().nullable().describe('the outcome'),
                users: z.number().int().describe('number of users finishing with the outcome'),
            })).describe('outcomes of the finished (completed or stopped) journeys'),
            steps: z.array(z.object({
                ...EXAM_JOURNEY_STEP_OUTPUT_SCHEMA,
                users: z.number().int().describe('number of users currently at the step'),
                status: EXAM_JOURNEY_STATUS_OUTPUT_SCHEMA,
                passed_users: z.number().int().optional().describe('number of users who already passed the step'),
                passed_visits: z.number().int().optional().describe('number of times the step was passed, including the repeated visits'),
                result_average: z.number().nullable().optional().describe('average result of the completed step in percentage'),
                time_spent_average: z.number().int().nullable().optional().describe('average time spent at the step in seconds'),
            })).describe('steps of the journey (every node except the decisions, actions, merges, organizers and teleports), in the order of their markers; end steps have no passed_* and *_average fields, the averages are null at questionless exams'),
        }),
    },
    // GET /exam:journey:user - Get the journey of a user started by an exam
    {
        name: 'edubase_get_exam_journey_user',
        description: "Get the journey of a user started by an exam: the status, the current step (with its deadline and the progress of a bundle), the history of the visited steps with their results and the decisions taken, and the manual changes made by the educators.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the starting exam)'),
            user: z.string().describe('user identification string'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            journey: z.string().describe('title of the journey'),
            user: z.string().describe('user identification string'),
            status: z.enum(['active', 'waiting', 'error', 'completed', 'stopped']).nullable().describe('status of the journey of the user, null if the user has not entered the journey yet (by starting the exam), no other fields are returned then'),
            outcome: z.string().nullable().optional().describe('outcome of the journey (only set if status is completed or stopped)'),
            error: z.string().optional().describe('code of the error, e.g. content-invalid, content-archived, exam-locked, exam-inactive, exam-closed, exam-unavailable, exam-attempts-exhausted, class-not-progressive, class-membership-missing, class-membership-expired, enroll-failed (only present if status is error)'),
            run: z.number().int().optional().describe('index of the current run of the journey (increased when the journey is restarted)'),
            step: z.object({
                ...EXAM_JOURNEY_STEP_OUTPUT_SCHEMA,
                time_start: z.string().nullable().describe('date and time the step was entered at'),
            }).nullable().optional().describe('the current step of the user, null if the journey is finished'),
            wait_until: z.string().optional().describe('date and time the waiting ends at (only present if status is waiting and the end is known)'),
            awaiting_approval: z.boolean().optional().describe('the user waits for an educator to approve or decline them at a gate step (only present if true)'),
            deadline: z.string().optional().describe('deadline of the current step (only present if status is active and the step has one)'),
            bundle: z.object({
                required: z.number().int().describe('number of contents to complete'),
                completed: z.number().int().describe('number of contents already completed'),
                items: z.array(EXAM_JOURNEY_CONTENT_OUTPUT_SCHEMA.extend({
                    completed: z.boolean(),
                })).describe('contents of the bundle and whether they are completed'),
            }).optional().describe('progress at the current bundle step (only present if status is active)'),
            time_start: z.string().optional().describe('date and time the user entered the journey at'),
            time_end: z.string().nullable().optional().describe('date and time the user finished the journey at'),
            steps_completed: z.number().int().optional().describe('number of the different exam, class, Quiz set and bundle steps completed in the current run (the start step included, the steps left by their deadline are not counted)'),
            steps_total: z.number().int().optional().describe('number of the exam, class, Quiz set and bundle steps of the journey (the start step included)'),
            steps_remaining: z.number().int().nullable().optional().describe('estimated number of steps still to be completed on the shortest way to the end (a lower bound), null if the journey is not running or no end can be reached'),
            flags: z.unknown().optional().describe('flags and counters set by the flag and counter actions, keyed by their name (only present if any)'),
            history: z.array(z.object({
                run: z.number().int().describe('index of the run'),
                visit: z.number().int().describe('index of the visit of the step within the run'),
                ...EXAM_JOURNEY_STEP_OUTPUT_SCHEMA,
                status: z.enum(['active', 'waiting', 'completed', 'expired', 'moved', 'stopped', 'error']).describe('status of the visit (expired: left on the timeout output when the deadline passed)'),
                time_start: z.string().nullable().describe('date and time the step was entered at'),
                time_end: z.string().nullable().describe('date and time the step was left at'),
                time_spent: z.number().int().nullable().describe('time spent taking the test of the step in minutes (time_spent_average of edubase_get_exam_journey is in seconds)'),
                result: z.number().optional().describe('result in percentage (only present if available)'),
                successful: z.boolean().optional().describe('the test was successful (only present if available)'),
                grade: z.string().optional().describe('grade of the test (only present if available)'),
                play: z.string().optional().describe('Quiz play identification string of the test completing the step (only present if available, see edubase_get_quiz_results_play)'),
                skills: z.unknown().optional().describe('skill results of the test, keyed by the skill identifier (only present if available)'),
                timeout: z.boolean().optional().describe('the step was left because its deadline passed (only present if true)'),
                items: z.array(EXAM_JOURNEY_CONTENT_OUTPUT_SCHEMA.extend({
                    result: z.number().optional(),
                    successful: z.boolean().optional(),
                    grade: z.string().optional(),
                    play: z.string().optional(),
                    time_completed: z.string().optional(),
                })).optional().describe('completed contents of a bundle step, with the test results like the visit (if available) and the completion time (only present if any)'),
                approval: z.enum(['approved', 'declined']).optional().describe('decision made at a gate step (only present for decided approvals)'),
                operator: z.string().nullable().optional().describe('user identification string of the educator making the decision at a gate step (only present for decided approvals)'),
                decisions: z.array(z.object({
                    decision: z.string().describe('key of the decision or action node'),
                    type: z.enum(['condition', 'split', 'notify', 'action', 'flag', 'counter', 'mark', 'merge']).nullable().describe('type of the node'),
                    title: z.string().nullable().describe('title of the node'),
                    output: z.string().nullable().describe('output taken (the key of a branch, else or next)'),
                    label: z.string().nullable().describe('label of the branch taken (if set)'),
                })).optional().describe('decisions and actions passed after the step, with the outputs taken (only present if any, organizers and teleports never listed, merges only as checkpoints)'),
            })).optional().describe('the visited steps of every run, in the order they were entered'),
            events: z.array(z.object({
                run: z.number().int().describe('index of the run'),
                type: z.enum(['move', 'stop', 'resume', 'restart']).describe('type of the change'),
                source: z.enum(['operator', 'publish', 'result', 'renewal', 'drill']).describe('source of the change (operator: made by an educator, publish: made by publishing a new version of the journey, the user was on a removed step, result: made by a changed result of a completed step, e.g. re-evaluation, manual scoring, extra points or invalidation, the user was routed again with the current result, because they had not done anything since the step, renewal: automatic renewal of a competency requirement, drill: spot check of an end node)'),
                from: z.object({
                    step: z.string().nullable(),
                    status: z.string().nullable(),
                }).describe('the step key and the journey status before the change'),
                to: z.object({
                    step: z.string().nullable(),
                    status: z.string().nullable(),
                }).describe('the step key and the journey status after the change'),
                operator: z.string().nullable().describe('user identification string of the educator making the change'),
                time: z.string().describe('date and time of the change'),
            })).optional().describe('manual changes of the journey of the user'),
        }),
    },
    // GET /exam:journey:graph - Export the journey started by an exam in the portable format
    {
        name: 'edubase_get_exam_journey_graph',
        description: "Export the draft or the published journey started by an exam in the portable JSON format. Use the edubase-exam-journeys skill to work with the format, or read the format with edubase_mcp_reference if the skill is not available.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the starting exam)'),
            graph: z.enum(['draft', 'published']).optional().describe('version to export (default: draft)'),
        }),
        outputSchema: EXAM_JOURNEY_GRAPH_OUTPUT_SCHEMA,
    },
    // PUT /exam:journey:graph - Replace the draft of the journey started by an exam
    {
        name: 'edubase_put_exam_journey_graph',
        description: "Replace the draft of the journey started by an exam with a journey in the portable JSON format (creating and enabling the journey if needed). Publish it with edubase_post_exam_journey_publish. Use the edubase-exam-journeys skill to build the nodes and settings, or read the format with edubase_mcp_reference if the skill is not available.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the starting exam)'),
            nodes: z.array(z.record(z.string(), z.unknown())).min(1).max(200).describe('nodes of the journey in the portable format'),
            settings: z.record(z.string(), z.unknown()).optional().describe('settings of the journey in the portable format, merged over the current settings'),
            schema: z.number().int().optional().describe('version of the format (default: 1)'),
        }),
        outputSchema: EXAM_JOURNEY_GRAPH_OUTPUT_SCHEMA.extend({
            ignored: z.array(z.string()).optional(),
        }),
    },
    // POST /exam:journey:publish - Publish the draft of the journey started by an exam
    {
        name: 'edubase_post_exam_journey_publish',
        description: "Publish the draft of the journey started by an exam, so the users continue on the new version. The draft can only be published if it has no errors (see the issues of edubase_get_exam_journey_graph). If some users are on nodes removed from the draft, a new node has to be specified for each of them with remap, otherwise the journey is not published and the affected nodes are listed in the error message. Needs the exam journeys feature to be enabled.",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string (the starting exam)'),
            remap: z.record(z.string(), z.string()).optional().describe('the users on the removed nodes are moved to these nodes, keyed by the key of the removed node, the value is the key of an existing node of the draft, or an empty string to stop the journeys of the users'),
        }),
        outputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            journey: z.string().describe('title of the journey'),
            active: z.boolean().describe('the journey is enabled'),
            version: z.number().int().describe('number of the published version'),
            published: z.string().nullable().describe('date and time the journey was published at'),
            unchanged: z.boolean().optional().describe('the draft equals the published version, so nothing was published (only present if true, remapped and issues are not returned then)'),
            remapped: z.record(z.string(), z.string().nullable()).optional().describe('the removed nodes the users were moved from, with the keys of their new nodes (null if their journeys were stopped, only present if any users were moved)'),
            issues: EXAM_JOURNEY_ISSUES_OUTPUT_SCHEMA.optional().describe('remaining warnings of the published version'),
            warning: z.string().optional().describe('the journey is published but disabled, the users do not enter it until it is enabled in the settings of the exam (only present if the journey is disabled)'),
        }),
    },
    // POST /exam:summary - Submit a new exam summary
    {
        name: 'edubase_post_exam_summary',
        description: "Submit a short summary of an exam, such as an AI-generated evaluation of its results. Keep it concise, format it with Markdown (HTML tags are escaped), and avoid personal information (names, usernames, contact details).",
        inputSchema: z.object({
            exam: z.string().describe('exam identification string'),
            language: z.string().optional().describe('summary language (default: language of the exam)'),
            type: z.enum(['ai']).optional().describe('type of summary (default: ai)'),
            summary: z.string().describe('summary text, at most 4000 characters, Markdown formatting is supported (bold, italic, lists, line breaks), HTML is not'),
            llm: z.string().optional().describe('name of the Large Language Model used to generate the summary (preferred: openai / claude / gemini)'),
            model: z.string().optional().describe('exact LLM model name used to generate the summary (requires llm)'),
        }).superRefine((data, ctx) => {
            if (data.model && !data.llm) {
                ctx.addIssue({
                    code: 'custom',
                    message: 'llm must be specified when model is provided',
                    path: ['llm'],
                });
            }
        }),
        outputSchema: z.object({}).optional(),
    },
];
