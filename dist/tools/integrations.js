import * as z from 'zod/v4';
export const EDUBASE_API_TOOLS_INTEGRATIONS = [
    // GET /integrations - List owned and managed integrations
    {
        name: 'edubase_get_integrations',
        description: "List owned and managed integrations. Returns integration identification strings, external identifiers and titles.",
        inputSchema: z.object({
            search: z.string().optional().describe('search string to filter results'),
            limit: z.number().int().optional().describe('limit number of results (default: 16, maximum: 256)'),
            page: z.number().int().optional().describe('page number (default: 1), not used in search mode!'),
        }),
        outputSchema: z.object({
            integrations: z.array(z.object({
                integration: z.string().describe('integration identification string'),
                id: z.string().nullable().optional().describe('external unique integration identifier (if set for the integration)'),
                title: z.string().describe('title of the integration'),
            })),
        }),
    },
    // GET /integration - Get/check integration
    {
        name: 'edubase_get_integration',
        description: "Get the details of an integration: title, type, whether it is active, its LTI version or SCIM provider and its secret expiry.",
        inputSchema: z.object({
            integration: z.string().describe('integration identification string'),
        }),
        outputSchema: z.object({
            integration: z.string().describe('integration identification string'),
            id: z.string().nullable().optional().describe('external unique integration identifier (if set for the integration)'),
            title: z.string().describe('title of the integration'),
            type: z.enum(['api', 'mcp', 'scim', 'moodle', 'canvas', 'd2l', 'schoology', 'lms']).describe('type of the integration'),
            active: z.boolean().describe('integration is active'),
            lti: z.enum(['1.0/1.1', '1.3']).describe('LTI version (LMS only)').optional(),
            scim_provider: z.enum(['generic', 'entra']).optional().describe('SCIM provider (SCIM only)'),
            secret_lifetime: z.number().int().nullable().optional().describe('effective secret lifetime in days, null if never expires'),
            secret_expired: z.boolean().optional().describe('secret expired, integration stopped until rotated'),
            secret_expires: z.string().optional().describe('UTC secret expiry'),
        }),
    },
    // POST /integration - Create a new API or LMS integration
    {
        name: 'edubase_post_integration',
        description: "Create a new API, MCP, SCIM provisioning or LMS (LTI 1.0/1.1 or 1.3) integration. New integrations are created inactive, enable them with edubase_patch_integration (active: true). Returns the integration identification string, get its keys with edubase_get_integration_keys.",
        inputSchema: z.object({
            title: z.string().describe('title of the integration'),
            description: z.string().optional().describe('optional short description'),
            type: z.enum(['api', 'mcp', 'scim', 'moodle', 'canvas', 'd2l', 'schoology', 'lms']).optional().describe('type of the integration (default: api), scim credentials only work for SCIM provisioning'),
            lti: z.enum(['1.0/1.1', '1.3']).optional().describe('LTI version, required for LMS integrations'),
            platform: z.string().optional().describe('LMS platform URL, required for LMS integrations'),
            scim_provider: z.enum(['generic', 'entra']).optional().describe('optional SCIM provider (default: generic), entra allows Entra workload federation'),
            secret_lifetime: z.number().int().min(0).max(9999).optional().describe('optional secret lifetime in days, 0 for never (default), not for LTI 1.3, capped by policy; scim: 1-1095, default max'),
            organization: z.string().optional().describe('organization identification string to assign the integration to, only an organization of the API application owner can be used, always the organization of the user for organizational members'),
        }).superRefine((data, ctx) => {
            if (data.type && !['api', 'mcp', 'scim'].includes(data.type)) {
                if (!data.lti) {
                    ctx.addIssue({
                        code: 'custom',
                        message: 'lti is required for LMS integrations',
                        path: ['lti'],
                    });
                }
                if (!data.platform) {
                    ctx.addIssue({
                        code: 'custom',
                        message: 'platform is required for LMS integrations',
                        path: ['platform'],
                    });
                }
            }
        }),
        outputSchema: z.object({
            integration: z.string().describe('integration identification string'),
        }),
    },
    // PATCH /integration - Update integration
    {
        name: 'edubase_patch_integration',
        description: "Enable or disable an integration, move it to another organization, set its secret lifetime or SCIM provider.",
        inputSchema: z.object({
            integration: z.string().describe('integration identification string'),
            active: z.boolean().optional().describe('enable or disable the integration'),
            secret_lifetime: z.number().int().min(0).max(9999).optional().describe('optional secret lifetime in days, 0 for never, as in edubase_post_integration'),
            scim_provider: z.enum(['generic', 'entra']).optional().describe('optional SCIM provider'),
            organization: z.string().optional().describe('organization identification string to move the integration to, as in edubase_post_integration, only by the owner (or an administrator), "none" (or empty) removes it'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // DELETE /integration - Remove integration
    {
        name: 'edubase_delete_integration',
        description: "Remove an integration. Confirm with the user first.",
        inputSchema: z.object({
            integration: z.string().describe('integration identification string'),
        }),
        outputSchema: z.object({}).optional(),
    },
    // GET /integration:keys - Get integration keys/secrets
    {
        name: 'edubase_get_integration_keys',
        description: "Get the keys and secrets of an integration: the app and secret of API, MCP and SCIM integrations, the consumer key and secret (LTI 1.0/1.1) or the JWK set URL and public key (LTI 1.3) of LMS integrations. Treat the secrets as confidential.",
        inputSchema: z.object({
            integration: z.string().describe('integration identification string'),
        }),
        outputSchema: z.object({
            app: z.string().describe('API application identification string (API, MCP and SCIM integrations only)').optional(),
            consumer: z.string().describe('consumer key, only present if the integration is an LMS integration using LTI 1.0/1.1').optional(),
            secret: z.string().describe('secret key (not for LTI 1.3)').optional(),
            expires: z.string().nullable().optional().describe('UTC secret expiry, null if never (with secret)'),
            jwk: z.string().describe('URL for the JWK (JSON Web Key) set, only present if the integration is an LMS integration using LTI 1.3').optional(),
            pem: z.string().describe('PEM formatted public key, only present if the integration is an LMS integration using LTI 1.3').optional(),
        }),
    },
    // POST /integration:keys - Rotate integration keys/secrets
    {
        name: 'edubase_post_integration_keys',
        description: "Rotate the keys and secrets of an integration and return the new ones, the previous keys stop working and the secret lifetime restarts. Confirm with the user first.",
        inputSchema: z.object({
            integration: z.string().describe('integration identification string'),
        }),
        outputSchema: z.object({
            app: z.string().describe('API application identification string (API, MCP and SCIM integrations only)').optional(),
            consumer: z.string().describe('consumer key, only present if the integration is an LMS integration using LTI 1.0/1.1').optional(),
            secret: z.string().describe('secret key (not for LTI 1.3)').optional(),
            expires: z.string().nullable().optional().describe('UTC secret expiry, null if never (with secret)'),
            jwk: z.string().describe('URL for the JWK (JSON Web Key) set, only present if the integration is an LMS integration using LTI 1.3').optional(),
            pem: z.string().describe('PEM formatted public key, only present if the integration is an LMS integration using LTI 1.3').optional(),
        }),
    },
];
