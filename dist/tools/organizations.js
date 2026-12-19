import * as z from 'zod/v4';
export const EDUBASE_API_TOOLS_ORGANIZATIONS = [
    // GET /organizations - List owned and managed organizations
    {
        name: 'edubase_get_organizations',
        description: "List owned and managed organizations. Returns organization identification strings, external identifiers and titles.",
        inputSchema: z.object({
            search: z.string().optional().describe('search string to filter results'),
            limit: z.number().int().optional().describe('limit number of results (default: 16, maximum: 256)'),
            page: z.number().int().optional().describe('page number (default: 1), not used in search mode!'),
        }),
        outputSchema: z.object({
            organizations: z.array(z.object({
                organization: z.string().describe('organization identification string'),
                id: z.string().nullable().optional().describe('external unique organization identifier (if set for the organization)'),
                title: z.string().describe('title of the organization'),
            })),
        }),
    },
    // GET /organization - Get/check organization
    {
        name: 'edubase_get_organization',
        description: "Get the details of an organization: title, external identifier and description.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            id: z.string().nullable().optional().describe('external unique organization identifier (if set for the organization)'),
            title: z.string().describe('title of the organization'),
            description: z.string().optional().describe('short description of the organization (only present if set for the organization)'),
        }),
    },
    // POST /organization - Create an organization
    {
        name: 'edubase_post_organization',
        description: "Create an organization with a title and optional description, website, contact details and custom fields. Returns the organization identification string.",
        inputSchema: z.object({
            title: z.string().describe('title of the organization'),
            description: z.string().optional().describe('optional short description'),
            domain: z.string().optional().describe('domain name (FQDN) for the organization without www prefix, needs special privileges to set!'),
            website: z.url().optional().describe('homepage URL'),
            email: z.email().optional().describe('contact email address'),
            phone: z.string().optional().describe('contact phone number'),
            custom: z.record(z.string(), z.string()).optional().describe('custom field data, keyed by field name (sent as `custom_{field}`), only if the specified field is configured for the target EduBase instance'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
    },
    // PATCH /organization - Update organization
    {
        name: 'edubase_patch_organization',
        description: "Update the title or custom fields of an organization.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            title: z.string().min(1).max(255).optional().describe('title of the organization'),
            custom: z.record(z.string(), z.string()).optional().describe('custom field data, keyed by field name (sent as `custom_{field}`), only if the specified field is configured for the target EduBase instance'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /organization - Remove organization
    {
        name: 'edubase_delete_organization',
        description: "Remove an organization. Only possible if it has no members other than its owner and the managed ones. Confirm with the user first.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /organization:members - List all members in an organization
    {
        name: 'edubase_get_organization_members',
        description: "List the members of an organization, with their names, departments, job roles, permission levels (to the organization, its contents and its members) and management restrictions.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
        outputSchema: z.object({
            members: z.array(z.object({
                user: z.string().describe('user identification string'),
                name: z.string().describe('name of the member'),
                department: z.string().nullable().optional().describe('name of the department (if member)'),
                job: z.string().nullable().optional().describe('name of the job role (if set)'),
                permission: z.object({
                    organization: z.string().describe('permission level to organization'),
                    content: z.string().describe('permission level to contents in organization'),
                    members: z.string().describe('permission level to members in organization'),
                    custom: z.boolean().describe('permission levels are customized for the member, not following the ones of the department'),
                }).describe('permissions'),
                restriction: z.object({
                    library: z.boolean().optional().describe('member is restricted from managing the library of the organization'),
                    competencies: z.boolean().optional().describe('member is restricted from managing the competencies of the organization and its members'),
                }).optional().describe('management restrictions of the member (only if the library is enabled in the organization)'),
            })),
        }),
    },
    // POST /organization:members - Assign user(s) to an organization
    {
        name: 'edubase_post_organization_members',
        description: "Assign user(s) to an organization. Updates memberships if already member of the organization. When department is not given, existing members are removed from their department and get the permission_ levels (or their defaults).",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            users: z.string().describe('comma-separated list of user identification strings'),
            department: z.string().optional().describe('optional name of department (or its external identifier if no department has this name), the competency assignments of the members moved to another department are updated, the competencies they only had through their previous department are lost, should not be used together with the permission_ fields, unless permission_custom is set'),
            job: z.string().optional().describe('optional name of job role (or its external identifier if no job role has this name), empty string removes the job role, the job role is kept when not specified, an unknown job role is an error, the competency assignments of the members with another job role are updated, the competencies they only had through their previous job role are lost'),
            permission_organization: z.enum(['member', 'teacher', 'reporter', 'supervisor', 'admin']).optional().describe('optional permission level to organization (member / teacher / reporter / supervisor / admin) (default: member)'),
            permission_content: z.enum(['none', 'view', 'report', 'control', 'modify', 'grant', 'admin']).optional().describe('optional permission level to contents in organization (none / view / report / control / modify / grant / admin) (default: none)'),
            permission_members: z.enum(['none', 'department', 'organization']).optional().describe('optional permission level to members in organization (none / department / organization) (default: none)'),
            permission_custom: z.boolean().optional().describe('customize the permission levels of the members inside the department (only used together with department, the permission_ fields not specified default to the ones of the department), members with custom permission levels keep them when the permission levels of the department are changed, set to false to make the members follow the permission levels of the department again, when not specified, custom permission levels are kept for the members staying in the same department and removed when moved to another department'),
            restriction_library: z.boolean().optional().describe('restrict the members from managing the library of the organization (documents, versions and types), even with a sufficient permission level (only available if the library is enabled in the organization, ignored otherwise), left unchanged when not specified (default for new members: false)'),
            restriction_competencies: z.boolean().optional().describe('restrict the members from managing the competencies of the organization and its members (competencies, requirements, assignments, completions, expiry dates and attachments), even with a sufficient permission level (only available if the library is enabled in the organization, ignored otherwise), left unchanged when not specified (default for new members: false)'),
            notify: z.boolean().optional().describe('notify users (default: false)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /organization:members - Remove user(s) from an organization
    {
        name: 'edubase_delete_organization_members',
        description: "Remove users from an organization by their user identification strings.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            users: z.string().describe('comma-separated list of user identification strings'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // POST /organizations:members - Assign user(s) to organization(s)
    {
        name: 'edubase_post_organizations_members',
        description: "Assign user(s) to organization(s). Updates memberships if already member of an organization. When department is not given, existing members are removed from their department and get the permission_ levels (or their defaults).",
        inputSchema: z.object({
            organizations: z.string().describe('comma-separated list of organization identification strings'),
            users: z.string().describe('comma-separated list of user identification strings'),
            department: z.string().optional().describe('optional name of department (or its external identifier if no department has this name), the competency assignments of the members moved to another department are updated, the competencies they only had through their previous department are lost'),
            job: z.string().optional().describe('optional name of job role (or its external identifier if no job role has this name), empty string removes the job role, the job role is kept when not specified or unknown in an organization, the competency assignments of the members with another job role are updated, the competencies they only had through their previous job role are lost'),
            permission_organization: z.enum(['member', 'teacher', 'reporter', 'supervisor', 'admin']).optional().describe('optional permission level to organization (member / teacher / reporter / supervisor / admin) (default: member)'),
            permission_content: z.enum(['none', 'view', 'report', 'control', 'modify', 'grant', 'admin']).optional().describe('optional permission level to contents in organization (none / view / report / control / modify / grant / admin) (default: none)'),
            permission_members: z.enum(['none', 'department', 'organization']).optional().describe('optional permission level to members in organization (none / department / organization) (default: none)'),
            permission_custom: z.boolean().optional().describe('customize the permission levels of the members inside the department (only used together with department, the permission_ fields not specified default to the ones of the department), members with custom permission levels keep them when the permission levels of the department are changed, set to false to make the members follow the permission levels of the department again, when not specified, custom permission levels are kept for the members staying in the same department and removed when moved to another department'),
            restriction_library: z.boolean().optional().describe('restrict the members from managing the library of the organization (documents, versions and types), even with a sufficient permission level (only available if the library is enabled in the organization, ignored otherwise), left unchanged when not specified (default for new members: false)'),
            restriction_competencies: z.boolean().optional().describe('restrict the members from managing the competencies of the organization and its members (competencies, requirements, assignments, completions, expiry dates and attachments), even with a sufficient permission level (only available if the library is enabled in the organization, ignored otherwise), left unchanged when not specified (default for new members: false)'),
            notify: z.boolean().optional().describe('notify users (default: false)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /organization:departments - List all departments in an organization
    {
        name: 'edubase_get_organization_departments',
        description: "List all departments in an organization, ordered by their hierarchy.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            departments: z.array(z.object({
                department: z.string().describe('name of the department'),
                id: z.string().nullable().optional().describe('external unique department identifier (if set for the department)'),
                parent: z.string().nullable().optional().describe('name of the parent department (null for root level departments)'),
                level: z.number().int().describe('depth of the department within the hierarchy (0 for root level departments)'),
                permission: z.object({
                    organization: z.string().describe('permission level to organization'),
                    content: z.string().describe('permission level to contents in organization'),
                    members: z.string().describe('permission level to members in organization'),
                }).describe('permissions given to the members of the department'),
                members: z.number().int().describe('number of (visible) members in the department'),
                members_custom: z.number().int().describe('number of (visible) members in the department with custom permission levels'),
                leaders: z.array(z.object({
                    user: z.string().describe('user identification string'),
                    name: z.string().describe('name of the leader'),
                })).describe('leaders of the department'),
            })),
        }),
    },
    // GET /organization:department - Get/check department of an organization
    {
        name: 'edubase_get_organization_department',
        description: "Get a department of an organization, identified by its name or external identifier: its parent, level in the hierarchy and the permissions given to its members.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            department: z.string().describe('name of the department (or its external identifier if no department has this name)'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            department: z.string().describe('name of the department'),
            id: z.string().nullable().optional().describe('external unique department identifier (if set for the department)'),
            parent: z.string().nullable().optional().describe('name of the parent department (null for root level departments)'),
            level: z.number().int().describe('depth of the department within the hierarchy (0 for root level departments)'),
            permission: z.object({
                organization: z.string().describe('permission level to organization'),
                content: z.string().describe('permission level to contents in organization'),
                members: z.string().describe('permission level to members in organization'),
            }).describe('permissions given to the members of the department'),
            members: z.number().int().describe('number of (visible) members in the department'),
            members_custom: z.number().int().describe('number of (visible) members in the department with custom permission levels'),
            leaders: z.array(z.object({
                user: z.string().describe('user identification string'),
                name: z.string().describe('name of the leader'),
            })).describe('leaders of the department'),
        }),
    },
    // POST /organization:department - Create a department in an organization
    {
        name: 'edubase_post_organization_department',
        description: "Create a department in an organization. Members of a department can see the members of the departments below it, but permissions are not inherited.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            title: z.string().min(1).max(255).describe('name of the department, must be unique within the organization'),
            id: z.string().max(64).optional().describe('optional external unique department identifier'),
            parent: z.string().optional().describe('optional name (or external identifier) of the parent department'),
            permission_organization: z.enum(['member', 'teacher', 'reporter', 'supervisor', 'admin']).optional().describe('optional permission level to organization given to the members (member / teacher / reporter / supervisor / admin) (default: member)'),
            permission_content: z.enum(['none', 'view', 'report', 'control', 'modify', 'grant', 'admin']).optional().describe('optional permission level to contents in organization given to the members (none / view / report / control / modify / grant / admin) (default: none)'),
            permission_members: z.enum(['none', 'department', 'organization']).optional().describe('optional permission level to members in organization given to the members (none / department / organization) (default: none)'),
            leaders: z.string().optional().describe('optional comma-separated list of user identification strings of the leaders (must be members of the organization, maximum 5)'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            department: z.string().describe('name of the department'),
            id: z.string().nullable().optional().describe('external unique department identifier (if set for the department)'),
        }),
    },
    // PATCH /organization:department - Update department of an organization
    {
        name: 'edubase_patch_organization_department',
        description: "Update department of an organization. Changed permissions are applied to the members of the department, except for the ones with custom permission levels.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            department: z.string().describe('name of the department (or its external identifier if no department has this name)'),
            title: z.string().min(1).max(255).optional().describe('new name of the department, must be unique within the organization'),
            id: z.string().max(64).optional().describe('external unique department identifier, empty string removes it'),
            parent: z.string().optional().describe('name (or external identifier) of the parent department, empty string moves the department to the root level, the department itself or a department below it cannot be the parent'),
            permission_organization: z.enum(['member', 'teacher', 'reporter', 'supervisor', 'admin']).optional().describe('permission level to organization given to the members (member / teacher / reporter / supervisor / admin)'),
            permission_content: z.enum(['none', 'view', 'report', 'control', 'modify', 'grant', 'admin']).optional().describe('permission level to contents in organization given to the members (none / view / report / control / modify / grant / admin)'),
            permission_members: z.enum(['none', 'department', 'organization']).optional().describe('permission level to members in organization given to the members (none / department / organization)'),
            permission_reset: z.boolean().optional().describe('reset the custom permission levels of the members, so every member follows the permission levels of the department (default: false)'),
            leaders: z.string().optional().describe('comma-separated list of user identification strings of the leaders (must be members of the organization, maximum 5), replaces the current leaders, empty string removes every leader'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /organization:department - Remove department from an organization
    {
        name: 'edubase_delete_organization_department',
        description: "Remove department from an organization. Members of the department are left without a department and lose the permissions (except for the custom ones, which are kept) and competencies given by it, departments below it are moved one level up.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            department: z.string().describe('name of the department (or its external identifier if no department has this name)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /organization:jobs - List all job roles in an organization
    {
        name: 'edubase_get_organization_jobs',
        description: "List all job roles in an organization, ordered by their name. Competencies can be assigned to job roles, so every member with the job role gets them automatically.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            jobs: z.array(z.object({
                job: z.string().describe('name of the job role'),
                id: z.string().nullable().optional().describe('external unique job role identifier (if set for the job role)'),
                members: z.number().int().describe('number of members with the job role'),
            })),
        }),
    },
    // GET /organization:job - Get/check job role of an organization
    {
        name: 'edubase_get_organization_job',
        description: "Get a job role of an organization, identified by its name or external identifier.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            job: z.string().describe('name of the job role (or its external identifier if no job role has this name)'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            job: z.string().describe('name of the job role'),
            id: z.string().nullable().optional().describe('external unique job role identifier (if set for the job role)'),
            members: z.number().int().describe('number of members with the job role'),
        }),
    },
    // POST /organization:job - Create a job role in an organization
    {
        name: 'edubase_post_organization_job',
        description: "Create a job role in an organization. Members can have one job role each, which can be used to assign competencies automatically.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            title: z.string().min(1).max(255).describe('name of the job role, must be unique within the organization'),
            id: z.string().max(64).optional().describe('optional external unique job role identifier'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            job: z.string().describe('name of the job role'),
            id: z.string().nullable().optional().describe('external unique job role identifier (if set for the job role)'),
        }),
    },
    // PATCH /organization:job - Update job role of an organization
    {
        name: 'edubase_patch_organization_job',
        description: "Update the name or the external identifier of a job role in an organization. Members keep the job role and its competencies.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            job: z.string().describe('name of the job role (or its external identifier if no job role has this name)'),
            title: z.string().min(1).max(255).optional().describe('new name of the job role, must be unique within the organization'),
            id: z.string().max(64).optional().describe('external unique job role identifier, empty string removes it'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /organization:job - Remove job role from an organization
    {
        name: 'edubase_delete_organization_job',
        description: "Remove job role from an organization. Members with the job role are left without a job role and lose the competencies given by it.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            job: z.string().describe('name of the job role (or its external identifier if no job role has this name)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /organization:competencies - List all competencies of an organization
    {
        name: 'edubase_get_organization_competencies',
        description: "List all competencies of an organization. Library and competencies must be enabled for the organization.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            competencies: z.array(z.object({
                competency: z.string().describe('competency identification string'),
                id: z.string().nullable().optional().describe('external unique competency identifier (if set for the competency)'),
                title: z.string().describe('title of the competency'),
                description: z.string().nullable().optional().describe('description of the competency (if set)'),
                regulations: z.array(z.object({
                    framework: z.string().describe('key of a built-in regulation (e.g. nis2, gdpr, iso-27001) or an own name'),
                    title: z.string(),
                    reference: z.string().nullable().describe('article or control'),
                    note: z.string().nullable(),
                })).describe('regulations and standards the competency refers to'),
                requirements: z.number().int().describe('number of requirements'),
                documents: z.number().int().describe('number of library documents attached'),
                assignments: z.object({
                    all: z.boolean().describe('assigned to every member of the organization'),
                    departments: z.number().int().describe('number of departments assigned to'),
                    jobs: z.number().int().describe('number of job roles assigned to (members get the competency through their department or their job role)'),
                    departments_jobs: z.number().int().describe('number of department and job role pairs assigned to'),
                    members: z.number().int().describe('number of members assigned to individually'),
                }),
                assigned: z.number().int().describe('number of visible members assigned to the competency'),
                status: z.object({
                    completed: z.number().int().describe('completed'),
                    progress: z.number().int().describe('in progress'),
                    waiting: z.number().int().describe('waiting for completion'),
                    expired: z.number().int().describe('expired'),
                    due: z.number().int().describe('due soon'),
                    overdue: z.number().int().describe('past the deadline'),
                    outdated: z.number().int().describe('outdated'),
                }).describe('number of assigned members by their competency status'),
            })),
        }),
    },
    // GET /organization:competency:requirements - List the requirements of a competency
    {
        name: 'edubase_get_organization_competency_requirements',
        description: "List the requirements of a competency, ordered by their priority. Library and competencies must be enabled for the organization of the competency.",
        inputSchema: z.object({
            competency: z.string().describe('competency identification string (or its external identifier when organization is specified)'),
            organization: z.string().optional().describe('optional organization identification string'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            competency: z.string().describe('competency identification string'),
            id: z.string().nullable().optional().describe('external unique competency identifier (if set for the competency)'),
            title: z.string().describe('title of the competency'),
            requirements: z.array(z.object({
                requirement: z.string().describe('requirement identification string'),
                title: z.string().nullable().describe('title of the requirement'),
                type: z.enum(['exam', 'class', 'document', 'journey', 'todo']).describe('type of the requirement'),
                optional: z.boolean().describe('requirement is optional'),
                description: z.string().optional().describe('description of the requirement (only present if set for the requirement)'),
                hours: z.number().optional().describe('training hours credited with every completion (only present if set)'),
                deadline: z.object({
                    type: z.enum(['date', 'days']).describe('type of the deadline'),
                    date: z.string().optional().describe('fixed deadline (only if type is date)'),
                    days: z.number().int().optional().describe('number of days available to complete the requirement (only if type is days)'),
                }).optional().describe('deadline of the requirement (only present if a deadline is configured)'),
                exam: z.object({
                    exam: z.string().describe('exam identification string'),
                    id: z.string().nullable().optional().describe('external unique exam identifier (if set for the exam)'),
                    title: z.string().describe('title of the exam'),
                }).nullable().optional().describe('the required exam (only present if type is exam, null if the exam is not available)'),
                class: z.object({
                    class: z.string().describe('class identification string'),
                    id: z.string().nullable().optional().describe('external unique class identifier (if set for the class)'),
                    title: z.string().describe('title of the class'),
                }).nullable().optional().describe('the required class (only present if type is class, null if the class is not available)'),
                document: z.object({
                    document: z.string().describe('document identification string'),
                    prefix: z.string().nullable().optional().describe('prefix of the document'),
                    title: z.string().describe('title of the document'),
                    archived: z.boolean().describe('document is archived'),
                }).nullable().optional().describe('the required library document (only present if type is document, null if the document is not available)'),
                journey: z.object({
                    exam: z.string().describe('exam identification string of the starting exam (see edubase_get_exam_journey)'),
                    title: z.string().describe('title of the journey'),
                    active: z.boolean().describe('the journey is enabled'),
                    outcomes: z.array(z.string()).describe('outcomes the journey has to be finished with to fulfill the requirement (empty if any outcome is accepted)'),
                    validity: z.object({
                        value: z.number().int(),
                        unit: z.enum(['days', 'months', 'years']),
                    }).nullable().describe('validity of a finish (null: never expires)'),
                    renewal_days: z.number().int().nullable().describe('days before the expiry the journey is restarted automatically (0: on the expiry day, null: no automatic renewal)'),
                }).nullable().optional().describe('the required exam journey (only present if type is journey, null if the journey is not available)'),
                todo: z.object({
                    type: z.enum(['default', 'document', 'exam', 'training', 'attestation', 'practical']).describe('type of the task (attestation: the member signs a statement by typing their full name, practical: an assessor evaluates the member against criteria)'),
                    attachments: z.boolean().describe('attachments can be uploaded'),
                    educators: z.array(z.object({
                        user: z.string().describe('user identification string'),
                        name: z.string().describe('name of the educator'),
                    })).optional().describe('educators of the training (only present if type is training, visible users only)'),
                    statement: z.string().optional().describe('statement to sign, with the requirement and competency titles filled in (only present if type is attestation)'),
                    fields: z.array(z.string()).optional().describe('labels of the fields to fill (only present if type is not default or attestation)'),
                }).optional().describe('the required task (only present if type is todo)'),
                documents: z.array(z.string()).optional().describe('identification strings of the library documents attached to the requirement (only present if there are any)'),
            })).describe('requirements ordered by their priority'),
        }),
    },
    // GET /organization:compliance - Get the competency compliance overview of an organization
    {
        name: 'edubase_get_organization_compliance',
        description: "Get the competency compliance overview of an organization, grouped by departments. Organization reporters see every visible member, department leaders only the members of the departments they lead. Can be limited to a department, a job role or a past day. Library and competencies must be enabled for the organization.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            department: z.string().optional().describe('optional name (or external identifier) of a department, limits to it and the departments below it'),
            job: z.string().optional().describe('optional name of job role (or its external identifier if no job role has this name) to limit the overview to its members'),
            date: z.string().optional().describe('optional past day (YYYY-MM-DD), the overview as at its end'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            scope: z.enum(['organization', 'departments']).describe('scope of the overview: organization (whole organization) / departments (only the departments led by the user)'),
            competencies: z.array(z.object({
                competency: z.string().describe('competency identification string'),
                id: z.string().nullable().optional().describe('external unique competency identifier (if set for the competency)'),
                title: z.string().describe('title of the competency'),
            })).describe('competencies with any assigned member within the scope'),
            departments: z.array(z.object({
                department: z.string().nullable().describe('name of the department (null for the members without a department, in organization scope only)'),
                id: z.string().nullable().optional().describe('external unique department identifier (if set for the department)'),
                parent: z.string().nullable().optional().describe('name of the parent department (null for root level departments)'),
                level: z.number().int().describe('depth of the department within the hierarchy (0 for root level departments)'),
                members: z.number().int().describe('number of members in the department'),
                competencies: z.array(z.object({
                    competency: z.string().describe('competency identification string'),
                    assigned: z.number().int().describe('number of members assigned to the competency'),
                    status: z.object({
                        completed: z.number().int().describe('completed'),
                        progress: z.number().int().describe('in progress'),
                        waiting: z.number().int().describe('waiting for completion'),
                        expired: z.number().int().describe('expired'),
                        due: z.number().int().describe('due soon'),
                        overdue: z.number().int().describe('past the deadline'),
                        outdated: z.number().int().describe('outdated'),
                    }).describe('number of assigned members by their competency status'),
                })).describe('competency statistics of the department (only competencies with assigned members are listed)'),
            })).describe('departments with any member or progress within the scope, ordered by their hierarchy'),
            assigned: z.number().int().describe('total number of competency assignments within the scope'),
            status: z.object({
                completed: z.number().int().describe('completed'),
                progress: z.number().int().describe('in progress'),
                waiting: z.number().int().describe('waiting for completion'),
                expired: z.number().int().describe('expired'),
                due: z.number().int().describe('due soon'),
                overdue: z.number().int().describe('past the deadline'),
                outdated: z.number().int().describe('outdated'),
            }).describe('total number of competency assignments by their status'),
        }),
    },
    // GET /user:organizations - List all organizations a user is member of
    {
        name: 'edubase_get_user_organizations',
        description: "List the organizations a user is member of, with their titles, links, the department of the user, the permission levels and the management restrictions.",
        inputSchema: z.object({
            user: z.string().describe('user identification string'),
        }),
        outputSchema: z.object({
            organizations: z.array(z.object({
                organization: z.string().describe('organization identification string'),
                id: z.string().nullable().optional().describe('external unique organization identifier (if set for the organization)'),
                title: z.string().describe('title of the organization'),
                link: z.string().describe('link to the organization manager page'),
                department: z.string().nullable().optional().describe('name of the department (if member)'),
                job: z.string().nullable().optional().describe('name of the job role (if set)'),
                permission: z.object({
                    organization: z.string().describe('permission level to organization'),
                    content: z.string().describe('permission level to contents in organization'),
                    members: z.string().describe('permission level to members in organization'),
                    custom: z.boolean().describe('permission levels are customized for the member, not following the ones of the department'),
                }).describe('permissions'),
                restriction: z.object({
                    library: z.boolean().optional().describe('member is restricted from managing the library of the organization'),
                    competencies: z.boolean().optional().describe('member is restricted from managing the competencies of the organization and its members'),
                }).optional().describe('management restrictions of the member (only if the library is enabled in the organization)'),
            })),
        }),
    },
    // POST /user:organizations - Assign user to organization(s)
    {
        name: 'edubase_post_user_organizations',
        description: "Assign user to organization(s). Updates membership if already member of an organization. When department is not given, existing members are removed from their department and get the permission_ levels (or their defaults).",
        inputSchema: z.object({
            user: z.string().describe('user identification string'),
            organizations: z.string().describe('comma-separated list of organization identification strings'),
            department: z.string().optional().describe('optional name of department (or its external identifier if no department has this name), the competency assignments of the members moved to another department are updated, the competencies they only had through their previous department are lost'),
            job: z.string().optional().describe('optional name of job role (or its external identifier if no job role has this name), empty string removes the job role, the job role is kept when not specified or unknown in an organization, the competency assignments of the members with another job role are updated, the competencies they only had through their previous job role are lost'),
            permission_organization: z.enum(['member', 'teacher', 'reporter', 'supervisor', 'admin']).optional().describe('optional permission level to organization (member / teacher / reporter / supervisor / admin) (default: member)'),
            permission_content: z.enum(['none', 'view', 'report', 'control', 'modify', 'grant', 'admin']).optional().describe('optional permission level to contents in organization (none / view / report / control / modify / grant / admin) (default: none)'),
            permission_members: z.enum(['none', 'department', 'organization']).optional().describe('optional permission level to members in organization (none / department / organization) (default: none)'),
            permission_custom: z.boolean().optional().describe('customize the permission levels of the members inside the department (only used together with department, the permission_ fields not specified default to the ones of the department), members with custom permission levels keep them when the permission levels of the department are changed, set to false to make the members follow the permission levels of the department again, when not specified, custom permission levels are kept for the members staying in the same department and removed when moved to another department'),
            restriction_library: z.boolean().optional().describe('restrict the members from managing the library of the organization (documents, versions and types), even with a sufficient permission level (only available if the library is enabled in the organization, ignored otherwise), left unchanged when not specified (default for new members: false)'),
            restriction_competencies: z.boolean().optional().describe('restrict the members from managing the competencies of the organization and its members (competencies, requirements, assignments, completions, expiry dates and attachments), even with a sufficient permission level (only available if the library is enabled in the organization, ignored otherwise), left unchanged when not specified (default for new members: false)'),
            notify: z.boolean().optional().describe('notify user (default: false)'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /user:organizations - Remove user from organization(s)
    {
        name: 'edubase_delete_user_organizations',
        description: "Remove a user from organizations by their organization identification strings.",
        inputSchema: z.object({
            user: z.string().describe('user identification string'),
            organizations: z.string().describe('comma-separated list of organization identification strings'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /organization:webhook - Get/check webhook configured in organization
    {
        name: 'edubase_get_organization_webhook',
        description: "Get a webhook of an organization: its title and whether it is active.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            webhook: z.string().describe('webhook identification string'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            webhook: z.string().describe('webhook identification string'),
            title: z.string().describe('title of the webhook'),
            active: z.boolean().describe('webhook is active'),
        }),
    },
    // POST /organization:webhook - Create a webhook for an organization
    {
        name: 'edubase_post_organization_webhook',
        description: "Create a webhook for an organization, called on exam or Quiz practice results, exam journey finishes and actions, or manual API triggers, with optional authentication and retries. Returns the webhook identification string. Test it with edubase_post_organization_webhook_trigger.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            title: z.string().describe('title of the webhook'),
            trigger_event: z.enum(['exam-play-result', 'quiz-play-result', 'journey-completed', 'journey-action', 'api']).describe('Type of event to trigger webhook (the users must be members of the organization): - exam-play-result: a user completes an exam in the organization - quiz-play-result: a user completes a Quiz set of the organization outside an exam (e.g. in practice mode) - journey-completed: a user finishes an exam journey started by an exam of the organization - journey-action: a user reaches an action node selecting this webhook on such a journey - api: a manual API call is made (useful for testing and debugging)'),
            endpoint: z.url().describe('URL to send webhook notifications to, Slack incoming webhook URLs get a text summary instead of the payload'),
            method: z.enum(['POST', 'GET']).optional().describe('HTTP method to use for webhook notifications (default: POST) - POST - GET'),
            authentication: z.enum(['none', 'key']).optional().describe('Type of authentication (default: none): - none: no authentication - key: use a secret key (or password) for authentication'),
            authentication_send: z.enum(['header', 'bearer', 'data']).optional().describe('How to send authentication data (default: data): - header: as header field - bearer: as Bearer token in Authorization header - data: as data field (in body or query string)'),
            authentication_send_header: z.string().optional().describe('name of header field to send authentication data in, required if authentication is set to key and authentication_send is set to header'),
            authentication_send_data: z.string().optional().describe('name of data field to send authentication data in, required if authentication is set to key and authentication_send is set to data (or not set)'),
            authentication_key: z.string().optional().describe('secret key (or password) to use for authentication, this or authentication_key_custom is required if authentication is set to key'),
            authentication_key_custom: z.string().optional().describe('name of an organization customer field holding the key (custom editions only), mutually exclusive with authentication_key'),
            extra_data: z.string().optional().describe('additional data (JSON encoded object) merged into the top level of every webhook payload, overriding the event fields of the same name'),
            retry: z.enum(['none', 'error']).optional().describe('How to retry webhook notifications on failure (default: none): - none: the notification is dropped after the first failed attempt - error: up to 3 more attempts, about an hour apart'),
        }),
        outputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            webhook: z.string().describe('webhook identification string'),
        }),
    },
    // PATCH /organization:webhook - Update organizational webhook
    {
        name: 'edubase_patch_organization_webhook',
        description: "Enable or disable a webhook of an organization. Notifications already waiting for delivery are still sent after disabling.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            webhook: z.string().describe('webhook identification string'),
            active: z.boolean().optional().describe('enable or disable webhook'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /organization:webhook - Remove webhook from organization
    {
        name: 'edubase_delete_organization_webhook',
        description: "Remove a webhook from an organization, no more notifications are sent to its endpoint and the ones waiting for delivery are discarded. Use edubase_patch_organization_webhook to only disable it.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            webhook: z.string().describe('webhook identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // POST /organization:webhook:trigger - Trigger an organizational webhook call with optional custom payload
    {
        name: 'edubase_post_organization_webhook_trigger',
        description: "Trigger an organizational webhook call with an optional custom payload, to test or debug it. Only triggers active webhooks with trigger_event set to api. Needs organization management permission.",
        inputSchema: z.object({
            organization: z.string().describe('organization identification string'),
            webhook: z.string().describe('webhook identification string'),
            data: z.string().optional().describe('custom payload, a JSON encoded object merged with the extra data of the webhook (invalid JSON is ignored)'),
        }),
        outputSchema: z.object({}).optional(),
    },
];
