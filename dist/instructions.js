import { EDUBASE_TOOLSET_NAMES, EDUBASE_TOOLSETS_ALWAYS_ENABLED, selectTools } from "./tools.js";
const EDUBASE_TOOLSET_GUIDES = {
    files: {
        summary: 'temporary file uploads for question images, attachments, certificate signatures, etc.',
        writeNotes: [
            'Files are uploaded in three steps: request an upload link with edubase_post_filebin_upload, upload the file with edubase_filebin, then pass the returned filebin identifier in the tool arguments.',
        ],
    },
    questions: {
        summary: 'questions',
        notes: [
            'Read the content of a question with edubase_post_question_export, edubase_get_question only checks that it exists.',
        ],
        writeNotes: [
            'edubase_post_question publishes new questions and updates existing ones (by their external id). Use LaTeX for mathematical notation, but NEVER with single dollar sign delimiters ($...$).',
        ],
    },
    quizzes: {
        summary: 'Quiz sets, their questions, settings, skills and grading presets',
        notes: [
            'Quiz set tools and fields are spelled "quizes" (e.g. edubase_get_quizes), not "quizzes".',
        ],
        writeNotes: [
            'Settings of Quiz sets and exams: edubase_post_*_settings changes individual settings, edubase_put_*_settings replaces all of them with the settings of another Quiz set or exam, edubase_patch_*_settings only copies the ones not configured yet.',
        ],
    },
    exams: {
        summary: 'exams, their settings, users, user data fields, status, rounds, certificates, branding and journeys',
        writeNotes: [
            'edubase_post_exam_users assigns existing users to an exam, edubase_post_exam_users_generate creates new exam accounts from patterns.',
            'edubase_post_exam_status only controls whether new tests can be started, edubase_post_exam_round closes the running tests and detaches the previous results.',
            'Exam journeys are edited as a draft with edubase_put_exam_journey_graph and only reach the users once published with edubase_post_exam_journey_publish.',
        ],
    },
    results: {
        summary: 'results of Quiz plays and exams, results exports, reports and certificate downloads',
        notes: [
            'Results: edubase_get_exam_results_user and edubase_get_quiz_results_play for one user or attempt, edubase_post_exam_results_export for every examinee as a CSV or XLSX file, edubase_get_exam_report and edubase_get_quiz_report for the other downloadable reports.',
        ],
    },
    users: {
        summary: 'users, their names, groups and login links',
        notes: [
            'edubase_get_user_me identifies the current user, edubase_get_users searches the managed users. The edubase_*_user, edubase_*_user_group and edubase_get_user_search tools only work if the policy of the integration allows them (the default policy does not).',
        ],
    },
    classes: {
        summary: 'classes, their members and assignments',
        writeNotes: [
            'Memberships can be set from either side: edubase_post_class_members (users to one class), edubase_post_classes_members (users to several classes) or edubase_post_user_classes (one user to several classes), and the same for organizations.',
        ],
    },
    organizations: {
        summary: 'organizations, their members, departments, job roles, competencies, compliance and webhooks',
    },
    integrations: {
        summary: 'API and LMS integrations and their keys',
    },
    tags: {
        summary: 'tags and their attachments to contents',
        notes: [
            'The edubase_*_content_* tools (tags, permissions, ownership transfers) take the content type in type and the identification string of the content in content.',
        ],
    },
    permissions: {
        summary: 'user permissions on contents and ownership transfers',
        notes: [
            'The edubase_*_content_* tools (tags, permissions, ownership transfers) take the content type in type and the identification string of the content in content.',
        ],
    },
    metrics: {
        summary: 'custom metrics',
    },
};
/* Short description of a toolset */
export function getToolsetSummary(toolset) {
    return EDUBASE_TOOLSET_GUIDES[toolset].summary;
}
/* Server instructions (sent to the client once during initialization, so shared knowledge does not have to be repeated in every tool description)
 * Clients cut them off: Claude Code reads 4096 characters (2048 in its older versions and in the Claude desktop app), so they have to stay shorter than that with every toolset enabled, and the sections are ordered by how much a missing one would hurt */
export function getServerInstructions(toolsets, readOnly, dynamic = false) {
    const selected = selectTools(toolsets, readOnly);
    const enabled = EDUBASE_TOOLSET_NAMES.filter((toolset) => selected.some((tool) => tool.toolset == toolset));
    const available = new Set(selected.map((tool) => tool.name));
    const sections = [
        `# EduBase MCP server

EduBase is an assessment and e-learning platform. Tools map to EduBase API endpoints and are named edubase_<method>_<endpoint> (e.g. edubase_get_user_me for GET /user:me), tools with the get method only read data.

When talking to the user, always call this integration and the data it reaches "EduBase" (e.g. "your EduBase account", "I found 3 exams in EduBase"), never "the MCP server", "the API", "the connector", "the tools" or other made-up names.`,
    ];
    /* Describe the limited configuration first, so missing tools are not searched for */
    const disabled = EDUBASE_TOOLSET_NAMES.filter((toolset) => !toolsets.includes(toolset));
    const limits = [];
    if (dynamic) {
        /* The toolsets mean nothing to the model unless it has to enable them, so they are only listed here */
        limits.push('Toolsets are enabled on demand: only the file upload tools are available at the start. Enable the toolsets needed for the task with edubase_enable_toolsets before using their tools, and check the enabled toolsets with edubase_list_toolsets: ' + enabled.filter((toolset) => !EDUBASE_TOOLSETS_ALWAYS_ENABLED.includes(toolset)).map((toolset) => `${toolset} (${EDUBASE_TOOLSET_GUIDES[toolset].summary})`).join('; ') + '.');
    }
    if (readOnly) {
        limits.push('The server runs in read-only mode: only tools that read data are available, nothing can be created, modified or deleted in this session. Tell the user if a request needs changes.');
    }
    if (disabled.length > 0) {
        limits.push(`Tools of the other toolsets (${disabled.join(', ')}) are not available in this session.`);
    }
    if (limits.length > 0) {
        sections.push(`## Configuration\n\n${limits.join('\n')}`);
    }
    /* Content hierarchy, with the typical flow if its tools are available */
    const flow = ['edubase_post_question', 'edubase_post_quiz', 'edubase_post_quiz_questions', 'edubase_post_exam', 'edubase_post_exam_users'];
    sections.push(`## Quiz hierarchy

Questions (many types, can be parametrized) are collected into Quiz sets, used for practice or to power exams. An exam is a time-limited, secured instance of exactly one Quiz set, questions can never be added to an exam directly.` + (flow.every((tool) => available.has(tool)) ? ` Typical flow: ${flow.slice(0, -1).join(', ')}, then ${flow[flow.length - 1]}.` : ''));
    sections.push(`## Conventions

- Objects are referenced by their identification strings (e.g. question, quiz, exam, user), returned by the list and create tools. The optional id fields are external identifiers set by integrations. A unique identifier set for a content on the website also works in square brackets (e.g. [spring-final]).
- List tools accept search, limit (default: 16, at most 256) and page, page is ignored when searching. Search or page through the results instead of guessing identification strings.` + (readOnly ? '' : `
- A call that had nothing to change says so, this is not a failure.
- Deleting, archiving, transferring ownership, starting a new exam round and rotating integration keys cannot be undone, confirm these with the user first.`));
    /* Disambiguation notes (only for the enabled toolsets with available tools) */
    const notes = [...new Set(enabled.flatMap((toolset) => [
            ...(EDUBASE_TOOLSET_GUIDES[toolset].notes || []),
            ...(readOnly ? [] : EDUBASE_TOOLSET_GUIDES[toolset].writeNotes || []),
        ]))];
    if (notes.length > 0) {
        sections.push('## Choosing tools\n\n' + notes.map((note) => `- ${note}`).join('\n'));
    }
    return sections.join('\n\n');
}
