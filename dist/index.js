#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { randomUUID } from "node:crypto";
import queryString from "query-string";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { InMemoryEventStore } from '@modelcontextprotocol/sdk/examples/shared/inMemoryEventStore.js';
import express from "express";
import bodyParser from "body-parser";
import { getClientIp, getHeaderValue, getFileBuffer, guardedRequest, expandCustomFields, isEmptyObjectSchema, stripSchemaDescriptions } from "./helpers.js";
import { configureProviders, getProviderConfig, getProviderOverride, rejectInvalidProviderConfig } from "./providers.js";
import { MANIFEST } from "./manifest.js";
import packageJson from '../package.json' with { type: "json" };
import * as z from 'zod/v4';
import { FormData } from "undici";
/* Version */
const VERSION = packageJson.version;
/* Enable SSE or Streamable HTTP mode */
const SSE = ((process.env.EDUBASE_SSE_MODE || 'false') == 'true');
const STREAMABLE_HTTP = ((process.env.EDUBASE_STREAMABLE_HTTP_MODE || 'false') == 'true');
/* SSRF protection */
const EDUBASE_ALLOW_PRIVATE_NETWORK = ((process.env.EDUBASE_ALLOW_PRIVATE_NETWORK || 'false') == 'true');
const EDUBASE_SSRF_PROTECTION = (STREAMABLE_HTTP || SSE) && !EDUBASE_ALLOW_PRIVATE_NETWORK;
const EDUBASE_FILEBIN_ALLOWED_HOSTS = (process.env.EDUBASE_FILEBIN_ALLOWED_HOSTS || '').split(',').map((host) => host.trim().toLowerCase()).filter((host) => host.length > 0);
/* Check required EduBase environment variables */
const EDUBASE_API_URL = process.env.EDUBASE_API_URL || 'https://www.edubase.net/api';
if (!SSE && !STREAMABLE_HTTP && EDUBASE_API_URL.length == 0) {
    console.error('Error: EDUBASE_API_URL environment variable is required with this transport mode');
    process.exit(1);
}
const EDUBASE_API_APP = process.env.EDUBASE_API_APP || '';
if (!SSE && !STREAMABLE_HTTP && EDUBASE_API_APP.length == 0) {
    console.error('Error: EDUBASE_API_APP environment variable is required with this transport mode');
    process.exit(1);
}
// EDUBASE_API_SECRET is accepted for clients configured from older registry metadata
const EDUBASE_API_KEY = process.env.EDUBASE_API_KEY || process.env.EDUBASE_API_SECRET || '';
if (!SSE && !STREAMABLE_HTTP && EDUBASE_API_KEY.length == 0) {
    console.error('Error: EDUBASE_API_KEY environment variable is required with this transport mode');
    process.exit(1);
}
/* OAuth 2.1 Protected Resource discovery */
const EDUBASE_OAUTH_AUTHORIZATION_SERVER = (process.env.EDUBASE_OAUTH_AUTHORIZATION_SERVER || EDUBASE_API_URL.replace(/\/api\/?$/, '') || 'https://www.edubase.net').replace(/\/$/, '');
const EDUBASE_OAUTH_RESOURCE_URL = (process.env.EDUBASE_OAUTH_RESOURCE_URL || EDUBASE_API_URL.replace(/\/api\/?$/, '/mcp') || 'https://www.edubase.net/mcp').replace(/\/$/, '');
const EDUBASE_OAUTH = ((process.env.EDUBASE_OAUTH || 'false') == 'true' && STREAMABLE_HTTP && EDUBASE_OAUTH_AUTHORIZATION_SERVER.length > 0 && EDUBASE_OAUTH_RESOURCE_URL.length > 0);
/* Supported tools and prompts */
import { EDUBASE_TOOLS_CONFIRM, parseToolsets, selectTools } from "./tools.js";
import { EDUBASE_SEARCH_CORE_TOOLS, EDUBASE_SEARCH_RESULT_BUDGET, EDUBASE_SEARCH_TOOL, EDUBASE_TOOL_TIERS, describeTool, getExecuteToolName, getToolTier, searchTools } from "./search.js";
import { selectPrompts, getPromptResult } from "./prompts.js";
import { registerResources, selectReferences, getReferenceUri } from "./resources.js";
import { getSiteUrl, getContentLinks } from "./links.js";
import { getServerInstructions, getToolsetSummary } from "./instructions.js";
const EDUBASE_FILTER_TOOLSETS = parseToolsets(process.env.EDUBASE_TOOLSETS);
if (EDUBASE_FILTER_TOOLSETS.unknown.length > 0) {
    console.error('Error: EDUBASE_TOOLSETS environment variable contains unknown toolsets: ' + EDUBASE_FILTER_TOOLSETS.unknown.join(', '));
    process.exit(1);
}
const EDUBASE_FILTER_READ_ONLY = ((process.env.EDUBASE_READONLY || 'false') == 'true');
/* Tool search mode: the API tools are searched and executed through a few fixed tools instead of being listed (for clients putting every listed tool into the context of the model) */
const EDUBASE_FILTER_SEARCH = ((process.env.EDUBASE_TOOL_SEARCH || 'false') == 'true');
if (process.env.EDUBASE_DYNAMIC_TOOLSETS == 'true' && !EDUBASE_FILTER_SEARCH) {
    console.error('Warning: EDUBASE_DYNAMIC_TOOLSETS is not supported anymore, every tool is listed. Use EDUBASE_TOOL_SEARCH=true to keep the tool list small');
}
/* Exams and Quiz sets of the account as resources (they read the account when listed, so they can be turned off, e.g. for registries inspecting the server without credentials) */
const EDUBASE_CONTENT_RESOURCES = ((process.env.EDUBASE_CONTENT_RESOURCES || 'true') == 'true');
const EDUBASE_TOOL_OPTIONS = { toolsets: EDUBASE_FILTER_TOOLSETS.toolsets, readOnly: EDUBASE_FILTER_READ_ONLY, search: EDUBASE_FILTER_SEARCH, contentResources: EDUBASE_CONTENT_RESOURCES };
/* Ask the user through the client (elicitation) to confirm the changes that cannot be undone, and to pick the question types of the prompts (only with clients supporting it) */
const EDUBASE_ELICITATION = ((process.env.EDUBASE_ELICITATION || 'true') == 'true');
/* Output schemas and structured tool results (fields by default, keeping the structure without the field descriptions, as the complete output schemas make up a large part of the tool list) */
const EDUBASE_OUTPUT_SCHEMAS_MODES = ['off', 'on', 'fields'];
const EDUBASE_OUTPUT_SCHEMAS = (process.env.EDUBASE_OUTPUT_SCHEMAS || 'fields').trim().toLowerCase();
if (!EDUBASE_OUTPUT_SCHEMAS_MODES.includes(EDUBASE_OUTPUT_SCHEMAS)) {
    console.error('Error: EDUBASE_OUTPUT_SCHEMAS environment variable must be one of: ' + EDUBASE_OUTPUT_SCHEMAS_MODES.join(', '));
    process.exit(1);
}
function withOutputSchema(schema) {
    /* Endpoints without output (the SDK does not list optional schemas, but would still require and validate their structured content) */
    if (isEmptyObjectSchema(schema)) {
        return undefined;
    }
    switch (EDUBASE_OUTPUT_SCHEMAS) {
        case 'on': return schema;
        case 'fields': return stripSchemaDescriptions(schema);
        default: return undefined;
    }
}
function withStructuredContent(value) {
    return (EDUBASE_OUTPUT_SCHEMAS != 'off') ? { structuredContent: value } : {};
}
/* Hosting providers supplying session configuration in the requests (disabled by default) */
const EDUBASE_CONFIG_PROVIDERS = configureProviders(process.env.EDUBASE_CONFIG_PROVIDERS);
if (EDUBASE_CONFIG_PROVIDERS.unknown.length > 0) {
    console.error('Error: EDUBASE_CONFIG_PROVIDERS environment variable contains unknown providers: ' + EDUBASE_CONFIG_PROVIDERS.unknown.join(', '));
    process.exit(1);
}
/* Create MCP server with appropriate EduBase configuration */
function getEduBaseApiUrl(req) {
    /* Use URL from provider configuration */
    return getProviderConfig(req)?.apiUrl ?? null;
}
function getEduBaseAuthentication(req) {
    let EDUBASE_API_APP = null;
    let EDUBASE_API_KEY = null;
    const providerConfig = getProviderConfig(req);
    if (providerConfig?.apiApp && providerConfig?.apiKey) {
        /* Use authentication from provider configuration */
        EDUBASE_API_APP = providerConfig.apiApp;
        EDUBASE_API_KEY = providerConfig.apiKey;
    }
    else if (getHeaderValue(req, 'edubase-api-app') && getHeaderValue(req, 'edubase-api-secret')) {
        /* Use authentication from request headers */
        EDUBASE_API_APP = getHeaderValue(req, 'edubase-api-app');
        EDUBASE_API_KEY = getHeaderValue(req, 'edubase-api-secret');
    }
    else if (getHeaderValue(req, 'authorization') && getHeaderValue(req, 'authorization').startsWith('Bearer ')) {
        /* Forward the bearer token to the EduBase API as is — API server understands both `base64(app:secret)` tokens and OAuth 2.1 IdP-issued access tokens. */
        const raw = getHeaderValue(req, 'authorization').slice('Bearer '.length).trim();
        if (raw.length > 0) {
            return { bearer: raw };
        }
    }
    if (EDUBASE_API_APP && EDUBASE_API_KEY) {
        return { app: EDUBASE_API_APP, secret: EDUBASE_API_KEY };
    }
    return null;
}
function getEduBaseToolOptions(req) {
    /* Use toolsets, read-only, tool search mode and content resources from provider configuration */
    const providerConfig = getProviderConfig(req);
    let toolsets = providerConfig?.toolsets ?? null;
    let readOnly = providerConfig?.readOnly ?? false;
    let search = providerConfig?.search ?? false;
    let contentResources = providerConfig?.contentResources ?? true;
    if (!toolsets) {
        /* Use toolsets from request headers or query parameters */
        toolsets = getHeaderValue(req, 'edubase-mcp-toolsets') || (typeof req.query?.toolsets == 'string' ? req.query.toolsets : null);
    }
    readOnly = readOnly || getHeaderValue(req, 'edubase-mcp-readonly') == 'true' || req.query?.read_only == 'true';
    search = search || getHeaderValue(req, 'edubase-mcp-tool-search') == 'true' || req.query?.tool_search == 'true';
    contentResources = contentResources && getHeaderValue(req, 'edubase-mcp-content-resources') != 'false' && req.query?.content_resources != 'false';
    const requested = parseToolsets(toolsets);
    if (requested.unknown.length > 0) {
        throw new Error('Unknown toolsets: ' + requested.unknown.join(', '));
    }
    return {
        toolsets: EDUBASE_TOOL_OPTIONS.toolsets.filter((toolset) => requested.toolsets.includes(toolset)),
        readOnly: EDUBASE_TOOL_OPTIONS.readOnly || readOnly,
        search: EDUBASE_TOOL_OPTIONS.search || search,
        contentResources: EDUBASE_TOOL_OPTIONS.contentResources && contentResources,
    };
}
function createMcpServer(apiUrl = null, authentication = null, toolOptions = EDUBASE_TOOL_OPTIONS) {
    /* EduBase API requests outside the tool calls (completions, resources): the bearer of the request is preferred, as in the tool calls, and the last one seen is used when the request has none (the completions do not get the request context) */
    let sessionAuthentication = authentication;
    const getRequestAuthentication = (extra) => {
        const requestBearer = extra?._meta?.bearer ?? extra?._meta?.override?.EDUBASE_OAUTH_BEARER;
        if (typeof requestBearer === 'string' && requestBearer.length > 0) {
            sessionAuthentication = { bearer: requestBearer };
        }
        return sessionAuthentication;
    };
    const apiRequest = (method, endpoint, data, extra) => sendEduBaseApiRequest(method, (apiUrl || EDUBASE_API_URL) + '/' + endpoint, data, getRequestAuthentication(extra));
    const siteUrl = getSiteUrl(apiUrl || EDUBASE_API_URL);
    /* Create MCP server instance */
    const server = new McpServer({
        name: MANIFEST.name,
        title: MANIFEST.title,
        version: VERSION,
        description: MANIFEST.description,
        icons: MANIFEST.icons.map(({ src, sizes, mimeType, theme }) => ({ src, sizes, mimeType, theme })),
        websiteUrl: MANIFEST.websiteUrl,
    }, {
        capabilities: {
            tools: {
                listChanged: true
            },
        },
        instructions: getServerInstructions(toolOptions.toolsets, toolOptions.readOnly, toolOptions.search),
    });
    /* Ask the user with a form (null if the client does not support it, or the user declined) */
    const elicitForm = (extra) => {
        if (!EDUBASE_ELICITATION || !server.server.getClientCapabilities()?.elicitation?.form) {
            return undefined;
        }
        return async (message, properties, required) => {
            const result = await server.server.elicitInput({ mode: 'form', message, requestedSchema: { type: 'object', properties: properties, required } }, { relatedRequestId: extra?.requestId });
            return (result.action == 'accept') ? (result.content || {}) : null;
        };
    };
    /* Configure request handlers */
    const searchLists = { exam: 'exams', quiz: 'quizes', class: 'classes' };
    selectPrompts(toolOptions.toolsets, toolOptions.readOnly, {
        searchContents: async (type, search) => {
            /* Suggest the titles of the matching contents */
            const response = await apiRequest('get', searchLists[type], { search: search || undefined, limit: 10 });
            return [...new Set((response?.[searchLists[type]] || []).map((item) => item.title))];
        },
    }).forEach((prompt) => {
        /* Register prompts */
        server.registerPrompt(prompt.name, { title: prompt.title, description: prompt.description, argsSchema: prompt.argsSchema }, async (args, extra) => {
            const elicit = elicitForm(extra);
            return getPromptResult(prompt, args, {
                search: toolOptions.search,
                readOnly: toolOptions.readOnly,
                /* A failed question (e.g. a client without multi-select support) falls back to the defaults */
                elicit: elicit ? async (...form) => elicit(...form).catch(() => null) : undefined,
            });
        });
    });
    registerResources(server, toolOptions.toolsets, apiRequest, toolOptions.contentResources);
    const references = selectReferences(toolOptions.toolsets);
    if (references.length > 0)
        server.registerTool('edubase_mcp_reference', {
            description: 'Read a reference document of EduBase formats, for writing questions and exam journeys without the EduBase skills: ' + references.map((reference) => `${reference.name} (${reference.description})`).join(', '),
            inputSchema: z.object({
                reference: z.enum(references.map((reference) => reference.name)).describe('name of the reference document'),
            }),
            annotations: {
                title: 'Read EduBase reference',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        }, async ({ reference }) => {
            /* The same documents as the reference resources, for the models that cannot read resources */
            const document = references.find((item) => item.name == reference);
            return {
                content: [{ type: 'text', text: `${document.text}\n\n(Also available as the ${getReferenceUri(document)} resource.)` }],
                isError: false,
            };
        });
    server.registerTool('edubase_mcp_server_version', {
        description: 'Get the MCP server version (only use for debugging).',
        annotations: {
            title: 'Get MCP Server Version',
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    }, async () => {
        /* Static response with server version, useful for testing connectivity and authentication */
        return {
            content: [{ type: 'text', text: VERSION }],
            isError: false,
        };
    });
    if ((!apiUrl && !EDUBASE_API_URL.match(/dockerhost/)) || (apiUrl && !apiUrl.match(/dockerhost/))) {
        server.registerTool('edubase_mcp_server_api', {
            description: 'Get the MCP server API URL (only use for debugging).',
            annotations: {
                title: 'Get MCP Server API URL',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
        }, async () => {
            /* Static response with server API URL, useful for testing connectivity and authentication */
            return {
                content: [{ type: 'text', text: apiUrl || EDUBASE_API_URL }],
                isError: false,
            };
        });
    }
    if (!toolOptions.readOnly && toolOptions.toolsets.includes('files'))
        server.registerTool('edubase_filebin', {
            description: 'Upload a local file or a file from a URL to the EduBase temporary file storage with a link requested from the API in advance.',
            inputSchema: z.object({
                filebin: z.string().describe("valid EduBase temporary filebin URL"),
                source: z.string().describe("file URL or local (absolute) file path on user computer"),
                filename: z.string().describe("the original file name (including extension)"),
            }),
            outputSchema: withOutputSchema(z.object({}).optional()),
            annotations: {
                title: 'Upload file to EduBase temporary file storage',
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: true,
            },
        }, async ({ filebin, source, filename }) => {
            try {
                /* Validate the upload destination before doing any work. When SSRF protection is active the destination is additionally IP-range filtered by guardedRequest below. */
                if (EDUBASE_FILEBIN_ALLOWED_HOSTS.length > 0) {
                    let filebinHost;
                    try {
                        filebinHost = new URL(filebin).hostname.toLowerCase();
                    }
                    catch {
                        throw new Error(`Invalid filebin URL: ${filebin}`);
                    }
                    const allowed = EDUBASE_FILEBIN_ALLOWED_HOSTS.some((host) => filebinHost === host || filebinHost.endsWith('.' + host));
                    if (!allowed) {
                        throw new Error(`Not allowed filebin host: ${filebinHost}`);
                    }
                }
                /* Get file content */
                const fileResult = await getFileBuffer(source, {
                    allowLocalFiles: !EDUBASE_SSRF_PROTECTION,
                    enforceSsrfProtection: EDUBASE_SSRF_PROTECTION,
                });
                if (!fileResult.success) {
                    throw new Error(fileResult.error);
                }
                /* Upload file (as form) */
                const form = new FormData();
                const fileBlob = new Blob([new Uint8Array(fileResult.buffer)]);
                form.append('file', fileBlob, filename);
                const uploadResponse = await guardedRequest(filebin, {
                    method: 'POST',
                    body: form,
                }, EDUBASE_SSRF_PROTECTION);
                const text = uploadResponse.body.toString('utf-8');
                return {
                    content: [{ type: 'text', text: text }],
                    isError: false,
                };
            }
            catch (error) {
                /* Request failed */
                return {
                    content: [{
                            type: 'text',
                            text: `${error instanceof Error ? error.message : String(error)}. Use \`curl\` to upload the file manually. Example command: \`curl -s -X POST -F "file=@/path/to/file" -H "Content-Type: multipart/form-data" ${filebin}\``,
                        }],
                    isError: true,
                };
            }
        });
    /* Call the EduBase API endpoint of a tool (structured: the tool is listed with its output schema, so the result has to carry structured content) */
    const callApiTool = async (tool, args, ctx, structured) => {
        const withStructured = (value) => structured ? withStructuredContent(value) : {};
        try {
            const name = tool.name;
            /* Decompose request and check arguments */
            if (!name.match(/^edubase_(get|post|patch|put|delete)_/)) {
                throw new Error('Invalid tool configuration');
            }
            if (!args) {
                throw new Error('No arguments provided');
            }
            /* Prefer the current request's bearer (threaded via _meta) over the closure-captured authentication, so that refreshed OAuth tokens take effect within an existing session without needing a new MCP session id. */
            const effectiveAuth = getRequestAuthentication(ctx);
            /* Ask the user to confirm the changes that cannot be undone */
            const elicit = EDUBASE_TOOLS_CONFIRM.has(name) ? elicitForm(ctx) : undefined;
            if (elicit) {
                const details = Object.entries(args).filter(([, value]) => value !== undefined && value !== '').map(([key, value]) => `${key}: ${typeof value == 'string' ? value : JSON.stringify(value)}`).join(', ');
                const answer = await elicit(`${tool.annotations?.title || name}${details ? ` (${details})` : ''}. This cannot be undone.`, {
                    confirm: { type: 'boolean', title: 'Yes, I want to do this', default: false },
                }, ['confirm']);
                if (answer?.confirm !== true) {
                    return {
                        content: [{ type: 'text', text: 'The user did not confirm this change in EduBase, nothing was changed. Do not retry unless the user asks for it again.' }],
                        isError: true,
                    };
                }
            }
            /* Prepare and send API request */
            const [, method, ...endpoint] = name.split('_');
            const request = tool.request ? tool.request(args) : { endpoint: endpoint.join(':'), args: args };
            const response = await sendEduBaseApiRequest(method, (apiUrl || EDUBASE_API_URL) + '/' + request.endpoint, expandCustomFields(request.args), effectiveAuth);
            /* Nothing had to be changed: a success for the model, but the SDK only accepts a result without the structured content of the output schema if it is flagged as an error */
            if (response === EDUBASE_API_NOT_MODIFIED) {
                const described = structured && !isEmptyObjectSchema(tool.outputSchema) && EDUBASE_OUTPUT_SCHEMAS != 'off';
                return {
                    content: [{ type: 'text', text: 'Nothing was changed in EduBase, as the requested values are already set (or there was nothing to do). This is not a failure, do not retry.' }],
                    ...(described ? {} : withStructured({})),
                    isError: described,
                };
            }
            /* Return response (with links to the contents in EduBase) */
            const links = getContentLinks(name, args, response, siteUrl);
            if (isEmptyObjectSchema(tool.outputSchema)) {
                /* Endpoint with empty output schema */
                return {
                    content: [{ type: 'text', text: structured ? '{}' : 'Success.' }, ...links],
                    ...withStructured({}),
                    isError: false,
                };
            }
            else if (response.length == 0) {
                /* Endpoint without response */
                return {
                    content: [{ type: 'text', text: 'Success.' }, ...links],
                    isError: false,
                };
            }
            else if (typeof response != 'object') {
                /* Response should be an object (hash or list) at this point */
                throw new Error('Invalid response');
            }
            else {
                /* Return response (schema will be validated automatically) */
                return {
                    content: [{ type: 'text', text: JSON.stringify(response) }, ...links],
                    ...withStructured(response),
                    isError: false,
                };
            }
        }
        catch (error) {
            /* Request failed */
            return {
                content: [{
                        type: 'text',
                        text: `${error instanceof Error ? error.message : String(error)}`,
                    }],
                isError: true,
            };
        }
    };
    /* Register tools (in tool search mode only the core ones, the rest is searched and executed) */
    const tools = selectTools(toolOptions.toolsets, toolOptions.readOnly);
    tools.filter((tool) => !toolOptions.search || EDUBASE_SEARCH_CORE_TOOLS.includes(tool.name)).forEach((tool) => {
        server.registerTool(tool.name, {
            description: tool.description,
            inputSchema: tool.inputSchema,
            outputSchema: withOutputSchema(tool.outputSchema),
            annotations: tool.annotations,
            ...(toolOptions.search ? { _meta: { 'anthropic/alwaysLoad': true } } : {}),
        }, async (args, ctx) => callApiTool(tool, args, ctx, true));
    });
    if (toolOptions.search && tools.length > 0) {
        /* Tool search mode: the tools are not listed, they are found with the search tool and run with the execute tool of their risk tier (the list never changes, so this works with every client) */
        const toolsets = [...new Set(tools.map((tool) => tool.toolset))];
        const tiers = EDUBASE_TOOL_TIERS.filter((tier) => tools.some((tool) => getToolTier(tool) == tier));
        const executeTools = tiers.map((tier) => getExecuteToolName(tier)).join(', ');
        /* Clients with their own tool search should not hide these as well */
        const meta = { 'anthropic/alwaysLoad': true };
        server.registerTool(EDUBASE_SEARCH_TOOL, {
            description: `Find the EduBase tools for a task: search with keywords (e.g. "exam results export", "add users to class") or with tool names, optionally within a toolset. Returns the best matches with their descriptions and input schemas, and the execute tool each of them has to be run with (${executeTools}). Search before running a tool for the first time, its arguments have to match the returned input schema. Toolsets: ` + toolsets.map((toolset) => `${toolset} (${getToolsetSummary(toolset)})`).join('; ') + '.',
            inputSchema: z.object({
                query: z.string().optional().describe('keywords of the task or the content (e.g. "create exam", "organization members"), or exact tool names, can be left empty with a toolset to list its tools'),
                toolset: z.enum(toolsets).optional().describe('only search the tools of this toolset'),
                limit: z.number().int().min(1).max(10).optional().describe('number of tools returned with their input schemas (default: 5, fewer if they are large)'),
            }),
            outputSchema: withOutputSchema(z.object({
                tools: z.array(z.object({
                    name: z.string().describe('tool name, pass it to the execute tool'),
                    description: z.string().describe('what the tool does'),
                    execute: z.string().describe('the execute tool running this tool'),
                    input: z.record(z.string(), z.unknown()).describe('JSON Schema of the arguments of the tool'),
                })).describe('the best matches'),
                more: z.array(z.string()).optional().describe('names of the further matches, search for a name to get its details'),
            })),
            annotations: {
                title: 'Find EduBase tools',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: false,
            },
            _meta: meta,
        }, async ({ query, toolset, limit }) => {
            const matches = searchTools(tools.filter((tool) => !toolset || tool.toolset == toolset), query || '');
            /* Detail the best matches until the result gets too large for the context of the model, name the rest */
            const detailed = [];
            let size = 0;
            for (const tool of matches.slice(0, limit || 5)) {
                const details = describeTool(tool);
                size += JSON.stringify(details).length;
                if (detailed.length > 0 && size > EDUBASE_SEARCH_RESULT_BUDGET) {
                    break;
                }
                detailed.push(details);
            }
            const more = matches.slice(detailed.length).map((tool) => tool.name);
            const result = {
                tools: detailed,
                ...(more.length > 0 ? { more: more.slice(0, 12) } : {}),
            };
            return {
                content: [{ type: 'text', text: (matches.length > 0) ? JSON.stringify(result) : `No EduBase tool matches "${query || ''}". Search with other keywords, or list the tools of a toolset by leaving the query empty: ${toolsets.join(', ')}.` }],
                ...withStructuredContent(result),
                isError: false,
            };
        });
        tiers.forEach((tier) => {
            const name = getExecuteToolName(tier);
            server.registerTool(name, {
                description: {
                    read: `Run an EduBase tool that only reads data (or generates a download link). Find the tool and its input schema with ${EDUBASE_SEARCH_TOOL} first, only the tools it marks with ${name} can be run here.`,
                    write: `Run an EduBase tool that creates or changes data. Find the tool and its input schema with ${EDUBASE_SEARCH_TOOL} first, only the tools it marks with ${name} can be run here.`,
                    destructive: `Run an EduBase tool making a change that cannot be undone: deleting or archiving, transferring ownership, starting a new exam round or rotating integration keys. Confirm with the user first. Find the tool and its input schema with ${EDUBASE_SEARCH_TOOL} first, only the tools it marks with ${name} can be run here.`,
                }[tier],
                inputSchema: z.object({
                    tool: z.string().describe(`name of the tool, as returned by ${EDUBASE_SEARCH_TOOL}`),
                    arguments: z.record(z.string(), z.unknown()).optional().describe('arguments of the tool, an object matching its input schema'),
                }),
                annotations: {
                    title: { read: 'Read from EduBase', write: 'Change in EduBase', destructive: 'Delete or irreversibly change in EduBase' }[tier],
                    readOnlyHint: tier == 'read',
                    destructiveHint: tier == 'destructive',
                    idempotentHint: tier == 'read',
                    openWorldHint: true,
                },
                _meta: meta,
            }, async ({ tool: toolName, arguments: toolArguments }, ctx) => {
                const failed = (text) => ({ content: [{ type: 'text', text }], isError: true });
                /* Only the tools of this risk tier can be run, so the annotations of the execute tool hold for every call */
                const tool = tools.find((item) => item.name == toolName.trim());
                if (!tool) {
                    const similar = searchTools(tools, toolName.replace(/^edubase_/, '').replace(/_/g, ' ')).slice(0, 5).map((item) => item.name);
                    return failed(`Unknown tool: ${toolName}.` + (similar.length > 0 ? ` Similar tools: ${similar.join(', ')}.` : '') + ` Find tools with ${EDUBASE_SEARCH_TOOL}.` + (toolOptions.readOnly ? ' The server runs in read-only mode, tools changing data are not available.' : ''));
                }
                if (getToolTier(tool) != tier) {
                    return failed(`${tool.name} has to be run with ${getExecuteToolName(getToolTier(tool))}, not with ${name}.`);
                }
                /* Check the arguments against the input schema of the tool (as the SDK does for the listed tools) */
                const parsed = await tool.inputSchema.safeParseAsync(toolArguments ?? {});
                if (!parsed.success) {
                    return failed(`Invalid arguments for ${tool.name}:\n${z.prettifyError(parsed.error)}\nCheck the input schema of the tool with ${EDUBASE_SEARCH_TOOL} (query: ${tool.name}).`);
                }
                return callApiTool(tool, parsed.data ?? {}, ctx, false);
            });
        });
    }
    return server;
}
/* EduBase API rate limits (via environment variables or configured defaults) */
const EDUBASE_API_MAXRATE_DEFAULT = {
    second: 10,
    minute: 1000
};
const EDUBASE_API_MAXRATE_ENV = {
    second: parseInt(process.env.EDUBASE_API_MAXRATE || ''),
    minute: parseInt(process.env.EDUBASE_API_MAXRATE60 || '')
};
const EDUBASE_API_MAXRATE = {
    second: Number.isInteger(EDUBASE_API_MAXRATE_ENV.second) ? EDUBASE_API_MAXRATE_ENV.second : EDUBASE_API_MAXRATE_DEFAULT.second,
    minute: Number.isInteger(EDUBASE_API_MAXRATE_ENV.minute) ? EDUBASE_API_MAXRATE_ENV.minute : EDUBASE_API_MAXRATE_DEFAULT.minute,
};
let requestRate = {
    second: 0,
    minute: 0,
    since: {
        second: Date.now(),
        minute: Date.now()
    }
};
function checkRateLimit() {
    const now = Date.now();
    if (now - requestRate.since.second > 1000) {
        /* New second, reset rate */
        requestRate.second = 0;
        requestRate.since.second = now;
    }
    if (now - requestRate.since.minute > 60000) {
        /* New minute, reset rate */
        requestRate.minute = 0;
        requestRate.since.minute = now;
    }
    if (requestRate.second >= EDUBASE_API_MAXRATE.second || requestRate.minute >= EDUBASE_API_MAXRATE.minute) {
        throw new Error('Rate limit exceeded');
    }
    requestRate.second++;
    requestRate.minute++;
}
const EDUBASE_TOKEN_CACHE_TTL_VALID = 60;
const EDUBASE_TOKEN_CACHE_TTL_INVALID = 5;
const EDUBASE_TOKEN_CACHE_MAX = 1024;
const edubaseTokenCache = new Map();
function invalidateEduBaseToken(bearer) {
    edubaseTokenCache.set(bearer, { valid: false, checkedAt: Date.now() });
}
async function validateEduBaseBearer(bearer, apiUrl) {
    const cached = edubaseTokenCache.get(bearer);
    if (cached) {
        const ttl = (cached.valid ? EDUBASE_TOKEN_CACHE_TTL_VALID : EDUBASE_TOKEN_CACHE_TTL_INVALID) * 1000;
        if (Date.now() - cached.checkedAt < ttl)
            return cached.valid;
    }
    try {
        /* The user:me is the cheapest authenticated endpoint and exists on every EduBase deployment */
        const response = await fetch(apiUrl + '/user:me', {
            method: 'GET',
            headers: {
                'Authorization': 'Bearer ' + bearer,
                'EduBase-API-Client': 'MCP',
                'EduBase-API-Transport': (STREAMABLE_HTTP) ? 'Streamable HTTP' : ((SSE) ? 'SSE' : 'Stdio'),
            },
        });
        const valid = response.status !== 401 && response.status !== 403;
        edubaseTokenCache.set(bearer, { valid, checkedAt: Date.now() });
        if (edubaseTokenCache.size > EDUBASE_TOKEN_CACHE_MAX) {
            /* Oldest entry wins eviction */
            const oldest = edubaseTokenCache.keys().next().value;
            if (oldest)
                edubaseTokenCache.delete(oldest);
        }
        return valid;
    }
    catch {
        /* Fail open on network errors, the tool call itself will surface the real failure */
        return true;
    }
}
/* Returned instead of the response of the calls that changed nothing (HTTP 304) */
const EDUBASE_API_NOT_MODIFIED = Symbol('EduBase API: not modified');
class EduBaseAuthError extends Error {
    constructor(message) { super(message); this.name = 'EduBaseAuthError'; }
}
async function sendEduBaseApiRequest(method, endpoint, data, authentication) {
    /* Check method and endpoint */
    method = method.toUpperCase();
    if (!['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
        throw new Error('Invalid method: "' + method + '"');
    }
    if (endpoint.length == 0) {
        throw new Error('Invalid endpoint');
    }
    /* Check rate limit */
    checkRateLimit();
    /* Prepare authentication: a bearer token (OAuth 2.1 access token, or legacy base64(app:secret))
     * takes precedence and is forwarded verbatim. Otherwise fall back to the App/Secret pair. */
    if (!authentication) {
        authentication = { app: EDUBASE_API_APP, secret: EDUBASE_API_KEY };
    }
    else if (!authentication.bearer) {
        if (!authentication.app || authentication.app.length == 0 || EDUBASE_API_APP.length > 0) {
            authentication.app = EDUBASE_API_APP;
        }
        if (!authentication.secret || authentication.secret.length == 0 || EDUBASE_API_KEY.length > 0) {
            authentication.secret = EDUBASE_API_KEY;
        }
    }
    /* Send request with input data */
    let headers = {
        'Content-Type': 'application/json',
        'Accept-Encoding': 'gzip',
        'EduBase-API-Client': 'MCP',
        'EduBase-API-Transport': (STREAMABLE_HTTP) ? 'Streamable HTTP' : ((SSE) ? 'SSE' : 'Stdio'),
    };
    if (authentication.bearer) {
        /* Authenticate with Bearer token */
        headers['Authorization'] = 'Bearer ' + authentication.bearer;
    }
    else if (authentication.app && authentication.secret) {
        /* Authenticate with custom EduBase API App/Secret headers */
        headers['EduBase-API-App'] = authentication.app;
        headers['EduBase-API-Secret'] = authentication.secret;
    }
    const response = await fetch(endpoint + (method == 'GET' ? '?' + queryString.stringify(data) : ''), {
        method: method,
        body: (method != 'GET' ? JSON.stringify(data) : undefined),
        headers: headers
    });
    if (response.status == 304) {
        /* The call would change nothing (documented as a success without content) */
        return EDUBASE_API_NOT_MODIFIED;
    }
    if (!response.ok) {
        /* Describe the failure with the error message and the error code of the API (most failed calls share the 403 status, the code tells them apart) */
        const errors = [response.headers.get('EduBase-API-Error'), response.headers.get('EduBase-API-Error-Code')].filter((value) => value);
        let detail = (response.statusText ? ` ${response.statusText}` : '') + (errors.length > 0 ? ` (${errors.join(', code: ')})` : '');
        if (response.status == 406 && response.headers.get('EduBase-API-Error') == 'Denied by policy') {
            detail += '. The policy of this EduBase integration does not allow this call, only EduBase can change that on request. Do not retry, use another tool or tell the user';
        }
        if (response.status === 401 || response.status === 403) {
            /* Drop cached "valid" state immediately so the next /mcp request triggers re-validation and returns a transport-level 401 + WWW-Authenticate, letting the MCP client refresh. */
            if (authentication?.bearer)
                invalidateEduBaseToken(authentication.bearer);
            throw new EduBaseAuthError(`EduBase API error: ${response.status}${detail}`);
        }
        throw new Error(`EduBase API error: ${response.status}${detail}`);
    }
    /* Parse response and return as object */
    let clonedResponse = response.clone();
    try {
        /* First try to decode as JSON */
        return await response.json();
    }
    catch (error) {
        /* Response might be empty string with a 200 status code */
        return await clonedResponse.text();
    }
}
/* OAuth 2.1 metadata (RFC 9728: the well-known path is inserted between the host and the path of the resource, e.g. /.well-known/oauth-protected-resource/mcp) */
function getProtectedResourceMetadataUrl() {
    try {
        const u = new URL(EDUBASE_OAUTH_RESOURCE_URL);
        return `${u.protocol}//${u.host}/.well-known/oauth-protected-resource${u.pathname.replace(/\/$/, '')}`;
    }
    catch {
        return EDUBASE_OAUTH_RESOURCE_URL.replace(/^(https?:\/\/[^\/]+)(.*)$/, '$1/.well-known/oauth-protected-resource$2');
    }
}
function getProtectedResourceMetadata() {
    return {
        resource: EDUBASE_OAUTH_RESOURCE_URL,
        authorization_servers: [EDUBASE_OAUTH_AUTHORIZATION_SERVER],
        bearer_methods_supported: ['header'],
        scopes_supported: MANIFEST.oauthScopes,
        resource_documentation: MANIFEST.docsUrl,
    };
}
/* MCP app manifests */
function getAppManifest() {
    return {
        schema_version: 'v1',
        name: MANIFEST.name,
        title: MANIFEST.title,
        version: MANIFEST.version,
        description: MANIFEST.description,
        categories: MANIFEST.categories,
        keywords: MANIFEST.keywords,
        website_url: MANIFEST.websiteUrl,
        documentation_url: MANIFEST.docsUrl,
        support_url: MANIFEST.supportUrl,
        status_url: MANIFEST.statusUrl,
        repository_url: MANIFEST.repositoryUrl,
        privacy_policy_url: MANIFEST.privacyUrl,
        terms_of_service_url: MANIFEST.termsUrl,
        legal_url: MANIFEST.legalUrl,
        contact_email: MANIFEST.contactEmail,
        legal_entity: MANIFEST.legalName,
        icons: MANIFEST.icons,
        icon_url: MANIFEST.icons[0]?.src,
        mcp: {
            endpoint: EDUBASE_OAUTH_RESOURCE_URL,
            transport: STREAMABLE_HTTP ? 'streamable-http' : (SSE ? 'sse' : 'stdio'),
            protocol_version: '2025-06-18',
        },
        auth: {
            type: 'oauth',
            version: '2.1',
            authorization_server: EDUBASE_OAUTH_AUTHORIZATION_SERVER,
            authorization_server_metadata_url: `${EDUBASE_OAUTH_AUTHORIZATION_SERVER}/.well-known/oauth-authorization-server`,
            protected_resource_metadata_url: getProtectedResourceMetadataUrl(),
            scopes: MANIFEST.oauthScopes,
            pkce_required: true,
            dynamic_client_registration: true,
        },
    };
}
function getAiPluginManifest() {
    return {
        schema_version: 'v1',
        name_for_model: MANIFEST.name.replace(/[^A-Za-z0-9_]/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'edubase',
        name_for_human: MANIFEST.title,
        description_for_model: MANIFEST.description,
        description_for_human: MANIFEST.description,
        auth: {
            type: 'oauth',
            client_url: `${EDUBASE_OAUTH_AUTHORIZATION_SERVER}/oauth/authorize`,
            authorization_url: `${EDUBASE_OAUTH_AUTHORIZATION_SERVER}/oauth/token`,
            scope: MANIFEST.oauthScopes.join(' '),
            authorization_content_type: 'application/x-www-form-urlencoded',
            verification_tokens: {},
        },
        api: {
            type: 'mcp',
            url: `${EDUBASE_OAUTH_RESOURCE_URL}`,
        },
        logo_url: MANIFEST.icons[0]?.src,
        contact_email: MANIFEST.contactEmail,
        legal_info_url: MANIFEST.legalUrl,
    };
}
/* Start MCP server */
if (STREAMABLE_HTTP) {
    /* Using HTTP with Streamable HTTP transport */
    const app = express();
    app.disable('x-powered-by');
    app.use(bodyParser.json());
    app.use('/mcp', rejectInvalidProviderConfig);
    const transports = {};
    if (EDUBASE_OAUTH) {
        /* Add OAuth 2.1 endpoints */
        app.get('/.well-known/oauth-protected-resource', (req, res) => { res.json(getProtectedResourceMetadata()); });
        app.get('/.well-known/oauth-protected-resource/mcp', (req, res) => { res.json(getProtectedResourceMetadata()); });
        app.get('/.well-known/mcp-app.json', (req, res) => { res.json(getAppManifest()); });
        app.get('/.well-known/openai-app.json', (req, res) => { res.json(getAppManifest()); });
        app.get('/.well-known/ai-plugin.json', (req, res) => { res.json(getAiPluginManifest()); });
        app.get('/manifest.json', (req, res) => { res.json(getAppManifest()); });
    }
    app.post('/mcp', async (req, res) => {
        const requestAuth = getEduBaseAuthentication(req);
        if (EDUBASE_OAUTH) {
            const sendUnauthorized = (error, description) => {
                res.setHeader('WWW-Authenticate', `Bearer realm="edubase-mcp", error="${error}", resource_metadata="${getProtectedResourceMetadataUrl()}"`);
                res.status(401).json({ error, error_description: description });
            };
            if (!requestAuth) {
                /* Reject unauthenticated requests with a 401 status and a WWW-Authenticate header pointing the client at the IdP for discovery */
                sendUnauthorized('invalid_request', 'Authentication required. Discover the authorization server via the WWW-Authenticate header.');
                return;
            }
            if (requestAuth.bearer) {
                /* Validate the bearer upfront so expired/revoked tokens surface as transport-level 401 + WWW-Authenticate (the signal MCP clients need to trigger their refresh flow). Without this, an expired token would only fail inside a tool call, which the SDK serialises as a JSON-RPC tool error wrapped in HTTP 200 — Claude would never know to refresh. */
                const apiUrlForCheck = getEduBaseApiUrl(req) || EDUBASE_API_URL;
                const valid = await validateEduBaseBearer(requestAuth.bearer, apiUrlForCheck);
                if (!valid) {
                    sendUnauthorized('invalid_token', 'The access token expired or was revoked. Use the refresh token to obtain a new one.');
                    return;
                }
            }
        }
        /* Handle POST requests */
        const sessionId = req.headers['mcp-session-id'];
        const isInitialize = isInitializeRequest(req.body);
        let transport;
        if (sessionId && transports[sessionId]) {
            /* Use existing session */
            transport = transports[sessionId];
        }
        else if (isInitialize) {
            /* Toolsets and read-only mode are fixed for the lifetime of the session */
            let toolOptions;
            try {
                toolOptions = getEduBaseToolOptions(req);
            }
            catch (error) {
                res.status(400).json({
                    jsonrpc: '2.0',
                    id: (req.body && typeof req.body === 'object' && 'id' in req.body) ? req.body.id : null,
                    error: {
                        code: -32602,
                        message: error instanceof Error ? error.message : String(error),
                    },
                });
                return;
            }
            /* New session: Accept this even if a stale `mcp-session-id` header is present (e.g. after a server restart) — the spec lets us treat any initialize request as a fresh session, and being permissive here avoids forcing the client to discover that its session is gone on a separate failed request first. */
            const eventStore = new InMemoryEventStore();
            transport = new StreamableHTTPServerTransport({
                sessionIdGenerator: () => randomUUID(),
                eventStore,
                onsessioninitialized: (sessionId) => {
                    transports[sessionId] = transport;
                }
            });
            transport.onclose = () => {
                if (transport.sessionId) {
                    delete transports[transport.sessionId];
                }
            };
            const server = createMcpServer(getEduBaseApiUrl(req), getEduBaseAuthentication(req), toolOptions);
            await server.connect(transport);
        }
        else if (sessionId) {
            /* Unknown session (most commonly: the server was restarted and lost its in-memory transport map): Per the MCP Streamable HTTP spec, respond with HTTP 404 so the client drops the stale session and re-initializes. Returning 400 would tell the client the request was malformed and cause it to retry the same broken request indefinitely. */
            res.status(404).json({
                jsonrpc: '2.0',
                id: (req.body && typeof req.body === 'object' && 'id' in req.body) ? req.body.id : null,
                error: {
                    code: -32001,
                    message: 'Session not found',
                    data: { reason: 'unknown-session', hint: 'Send a new initialize request without an mcp-session-id header to start a fresh session.' },
                },
            });
            return;
        }
        else {
            /* No session ID and not an initialize request — the request can't be routed anywhere */
            res.status(400).json({
                jsonrpc: '2.0',
                id: null,
                error: {
                    code: -32600,
                    message: 'Bad Request: an mcp-session-id header or an initialize request is required.',
                },
            });
            return;
        }
        try {
            const params = req.body?.params || {};
            params._meta = {
                ip: getClientIp(req),
                headers: req.headers,
                override: getProviderOverride(req),
                bearer: requestAuth?.bearer,
            };
            await transport.handleRequest(req, res, { ...req.body, params });
        }
        catch (error) {
            console.error("Error handling POST request for session (" + sessionId + "): " + error);
            res.status(500).send();
        }
    });
    app.get('/mcp', async (req, res) => {
        /* The response depends on Accept, caches must not serve one kind of response for the other */
        res.set('Vary', 'Accept');
        /* MCP clients opening an SSE stream: not supported in stateless mode according to specification */
        if ((req.headers.accept || '').includes('text/event-stream')) {
            res.status(405).set('Allow', 'POST').send('Method Not Allowed');
            return;
        }
        /* Browsers, crawlers and AI fetchers get a short description of the endpoint */
        const lines = [
            '# EduBase MCP server',
            '',
            `This is the remote Model Context Protocol (MCP) endpoint of EduBase: ${EDUBASE_OAUTH_RESOURCE_URL}`,
            '',
            '- Transport: Streamable HTTP (POST requests to this address)',
            /* OAuth metadata is only served when OAuth is enabled */
            ...(EDUBASE_OAUTH ? [
                '- Authentication: OAuth 2.1 (authorization code with PKCE), or a Bearer token made of an EduBase integration app ID and secret',
                `- OAuth metadata: ${getProtectedResourceMetadataUrl()}`,
            ] : [
                '- Authentication: a Bearer token made of an EduBase integration app ID and secret',
            ]),
            '- Source code and setup guide: https://github.com/EduBase/MCP',
            '- Developer documentation: https://developer.edubase.net/',
        ];
        res.status(200).set('Allow', 'GET, POST, DELETE');
        if ((req.headers.accept || '').includes('text/html'))
            res.type('html').send('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>EduBase MCP server</title><meta name="robots" content="noindex"></head><body><pre>' + lines.join('\n').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre></body></html>');
        else
            res.type('text/markdown').send(lines.join('\n') + '\n');
    });
    app.delete('/mcp', async (req, res) => {
        /* Handle DELETE requests */
        const sessionId = req.headers['mcp-session-id'];
        if (!sessionId) {
            res.status(400).send('Missing mcp-session-id header');
            return;
        }
        if (!transports[sessionId]) {
            /* Idempotent: deleting a session that doesn't exist (already cleaned up, or server restarted) should succeed silently. Returning 404 is also spec-compliant but 204 keeps client logic simple. */
            res.status(204).send();
            return;
        }
        try {
            const transport = transports[sessionId];
            await transport.handleRequest(req, res);
        }
        catch (error) {
            console.error("Error handling DELETE request for session (" + sessionId + "): " + error);
            res.status(500).send();
        }
    });
    app.get('/health', async (_, res) => {
        /* Health check endpoint */
        res.status(200).send();
    });
    const EDUBASE_HTTP_PORT = parseInt(process.env.EDUBASE_HTTP_PORT || process.env.PORT || '3000');
    app.listen(EDUBASE_HTTP_PORT, () => {
        console.error("EduBase MCP server is now listening on HTTP port " + EDUBASE_HTTP_PORT + " with Streamable HTTP transport" + (EDUBASE_OAUTH ? " and OAuth 2.1 authentication" : ""));
    });
    process.on('SIGTERM', () => {
        /* Graceful shutdown */
        console.error("Received SIGTERM, shutting down EduBase MCP server...");
        process.exit(0);
    });
}
else if (SSE) {
    /* Using HTTP with SSE transport */
    const app = express();
    app.use(bodyParser.json());
    app.disable('x-powered-by');
    app.use(['/sse', '/messages'], rejectInvalidProviderConfig);
    const transports = {};
    app.get('/sse', async (req, res) => {
        /* Handle SSE sessions (but prefer Streamable HTTP) */
        let toolOptions;
        try {
            toolOptions = getEduBaseToolOptions(req);
        }
        catch (error) {
            res.status(400).send(error instanceof Error ? error.message : String(error));
            return;
        }
        const transport = new SSEServerTransport('/messages', res);
        transports[transport.sessionId] = transport;
        res.on('close', () => {
            delete transports[transport.sessionId];
        });
        try {
            const server = createMcpServer(getEduBaseApiUrl(req), getEduBaseAuthentication(req), toolOptions);
            await server.connect(transport);
        }
        catch (error) {
            console.error("Error connecting transport to MCP server for session (" + transport.sessionId + "): " + error);
        }
    });
    app.post('/messages', async (req, res) => {
        /* Handle MCP messages */
        const sessionId = req.query.sessionId;
        const transport = transports[sessionId] ?? Object.values(transports)[0];
        if (transport) {
            try {
                const params = req.body?.params || {};
                params._meta = {
                    ip: getClientIp(req),
                    headers: req.headers,
                    override: getProviderOverride(req),
                    bearer: getEduBaseAuthentication(req)?.bearer,
                };
                await transport.handlePostMessage(req, res, { ...req.body, params });
            }
            catch (error) {
                console.error("Error handling message for session (" + sessionId + "): " + error);
                res.status(500).send();
            }
        }
        else {
            /* Unknown session (most commonly: server restart): Per the MCP spec for SSE transport, 404 signals to the client that it should re-open the SSE channel; 400 would tell it the request was malformed and cause an infinite retry loop. */
            res.status(404).json({
                jsonrpc: '2.0',
                id: (req.body && typeof req.body === 'object' && 'id' in req.body) ? req.body.id : null,
                error: {
                    code: -32001,
                    message: 'Session not found',
                    data: { reason: 'unknown-session', hint: 'Re-open the SSE channel at /sse to start a fresh session.' },
                },
            });
        }
    });
    app.get('/health', async (_, res) => {
        /* Health check endpoint */
        res.status(200).send();
    });
    const EDUBASE_HTTP_PORT = parseInt(process.env.EDUBASE_HTTP_PORT || process.env.PORT || '3000');
    app.listen(EDUBASE_HTTP_PORT, () => {
        console.error("EduBase MCP server is now listening on HTTP port " + EDUBASE_HTTP_PORT + " with SSE transport");
    });
    process.on('SIGTERM', () => {
        /* Graceful shutdown */
        console.error("Received SIGTERM, shutting down EduBase MCP server...");
        process.exit(0);
    });
}
else {
    /* Using stdio transport */
    async function runMcpServer() {
        const transport = new StdioServerTransport();
        const server = createMcpServer();
        await server.connect(transport);
        console.error("EduBase MCP server is now listening on standard input/output");
    }
    runMcpServer().catch((error) => {
        console.error("Cannot start EduBase MCP server: ", error);
        process.exit(1);
    });
}
