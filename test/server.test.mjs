/* Regression tests for the tool listing of the built MCP server (run with: npm test) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const SERVER = fileURLToPath(new URL('../dist/index.js', import.meta.url));

/* Size budgets (in characters of JSON): raise them deliberately when adding tools, as every client pays for the tool list in every session */
const BUDGET = {
	toolsCount: 155,
	toolsListSize: 259_900,
	toolsListSizeWithoutOutputSchemas: 181_900,
	toolsListSizeWithOutputSchemas: 339_500,
	toolSize: 20_000,
	/* Tool search mode: the tool list, and a search result with the details of the matching tools */
	searchToolsCount: 14,
	searchToolsListSize: 15_500,
	searchResultSize: 14_000,
	/* Claude Code cuts the server instructions at 4096 characters, its older versions and the Claude desktop app at 2048 */
	instructionsSize: 4_096,
	instructionsHeadSize: 2_048,
	descriptionMinLength: 40,
};

/* Start the server over stdio with the given environment */
async function connect(env = {}, capabilities = {}) {
	const transport = new StdioClientTransport({
		command: process.execPath,
		args: [SERVER],
		env: { PATH: process.env.PATH, EDUBASE_API_URL: 'http://127.0.0.1:9/api', EDUBASE_API_APP: 'app', EDUBASE_API_KEY: 'secret', ...env },
		stderr: 'ignore',
	});
	const client = new Client({ name: 'edubase-mcp-test', version: '1.0.0' }, { capabilities });
	await client.connect(transport);
	return client;
}

/* Fake EduBase API recording the requests, answering with the response of the endpoint (an empty object by default) */
async function startApi(responses = {}) {
	const requests = [];
	const api = createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => body += chunk);
		req.on('end', () => {
			const url = new URL(req.url, 'http://localhost');
			requests.push({ method: req.method, endpoint: url.pathname.replace(/^\/api\//, ''), query: Object.fromEntries(url.searchParams), body: body ? JSON.parse(body) : null });
			res.setHeader('Content-Type', 'application/json');
			res.end(JSON.stringify(responses[url.pathname.replace(/^\/api\//, '')] ?? {}));
		});
	});
	api.listen(0, '127.0.0.1');
	await once(api, 'listening');
	return { api, requests, url: `http://127.0.0.1:${api.address().port}/api`, site: `http://127.0.0.1:${api.address().port}` };
}
async function listTools(client) {
	return (await client.listTools()).tools;
}

test('tool list stays within the size budgets', async () => {
	const client = await connect();
	try {
		const tools = await listTools(client);
		const size = JSON.stringify(tools).length;
		console.log(`tools: ${tools.length}, tools/list: ${size} characters, instructions: ${client.getInstructions()?.length} characters`);
		assert.ok(tools.length <= BUDGET.toolsCount, `${tools.length} tools, budget is ${BUDGET.toolsCount}`);
		assert.ok(size <= BUDGET.toolsListSize, `tools/list is ${size} characters, budget is ${BUDGET.toolsListSize}`);
		for (const tool of tools) {
			const toolSize = JSON.stringify(tool).length;
			assert.ok(toolSize <= BUDGET.toolSize, `${tool.name} is ${toolSize} characters, budget is ${BUDGET.toolSize}`);
		}
		assert.ok(client.getInstructions().length <= BUDGET.instructionsSize, `instructions are ${client.getInstructions().length} characters, budget is ${BUDGET.instructionsSize}`);
	} finally {
		await client.close();
	}
});

test('output schemas follow the configured mode', async () => {
	/* Schema descriptions are strings, properties named description are objects */
	const countDescriptions = (value) => (value && typeof value == 'object') ? Object.entries(value).reduce((count, [key, item]) => count + ((key == 'description' && typeof item == 'string') ? 1 : countDescriptions(item)), 0) : 0;

	const off = await connect({ EDUBASE_OUTPUT_SCHEMAS: 'off' });
	try {
		const tools = await listTools(off);
		const size = JSON.stringify(tools).length;
		console.log(`tools/list without output schemas: ${size} characters`);
		assert.deepEqual(tools.filter((tool) => tool.outputSchema).map((tool) => tool.name), []);
		assert.ok(size <= BUDGET.toolsListSizeWithoutOutputSchemas, `tools/list without output schemas is ${size} characters, budget is ${BUDGET.toolsListSizeWithoutOutputSchemas}`);
	} finally {
		await off.close();
	}

	const on = await connect({ EDUBASE_OUTPUT_SCHEMAS: 'on' });
	try {
		const tools = await listTools(on);
		const size = JSON.stringify(tools).length;
		console.log(`tools/list with output schemas: ${size} characters`);
		assert.ok(tools.some((tool) => tool.name == 'edubase_get_exams' && countDescriptions(tool.outputSchema) > 0), 'output schemas with descriptions are missing');
		assert.ok(size <= BUDGET.toolsListSizeWithOutputSchemas, `tools/list with output schemas is ${size} characters, budget is ${BUDGET.toolsListSizeWithOutputSchemas}`);
	} finally {
		await on.close();
	}

	const fields = await connect();
	try {
		const tools = await listTools(fields);
		const size = JSON.stringify(tools).length;
		const exams = tools.find((tool) => tool.name == 'edubase_get_exams');
		assert.ok(exams.outputSchema?.properties?.exams, 'output schema fields are missing');
		assert.deepEqual(tools.filter((tool) => countDescriptions(tool.outputSchema) > 0).map((tool) => tool.name), [], 'output schemas still have descriptions');
	} finally {
		await fields.close();
	}

	const child = spawn(process.execPath, [SERVER], { env: { PATH: process.env.PATH, EDUBASE_API_APP: 'app', EDUBASE_API_KEY: 'secret', EDUBASE_OUTPUT_SCHEMAS: 'true' }, stdio: ['pipe', 'ignore', 'ignore'] });
	const [code] = await once(child, 'exit');
	assert.equal(code, 1, 'invalid output schemas mode should stop the server');
});

test('tools have unique names, descriptive descriptions and annotations', async () => {
	const client = await connect();
	try {
		const tools = await listTools(client);
		assert.equal(new Set(tools.map((tool) => tool.name)).size, tools.length, 'duplicate tool names');
		for (const tool of tools) {
			assert.match(tool.name, /^edubase_[a-z_]+$/, `invalid tool name: ${tool.name}`);
			assert.ok((tool.description || '').length >= BUDGET.descriptionMinLength, `${tool.name} has a too short description: "${tool.description}"`);
			assert.equal(typeof tool.annotations?.readOnlyHint, 'boolean', `${tool.name} has no readOnlyHint annotation`);
		}
	} finally {
		await client.close();
	}
});

test('instructions only reference existing tools', async () => {
	const client = await connect();
	try {
		const names = new Set((await listTools(client)).map((tool) => tool.name));
		const references = [...new Set(client.getInstructions().match(/edubase_[a-z_]+[a-z]/g))];
		/* Patterns like edubase_post_*_settings are matched as their method prefix only */
		const unknown = references.filter((name) => !names.has(name) && !/^edubase_(get|post|put|patch|delete)$/.test(name));
		assert.deepEqual(unknown, [], 'instructions reference unknown tools');
	} finally {
		await client.close();
	}
});

/* Example arguments of the prompts */
const PROMPT_EXAMPLES = {
	edubase_prompt_create_question: { type: 'CHOICE', subject: 'Photosynthesis' },
	edubase_prompt_questions_from_document: { document: 'attached', questions: '', quiz: 'Biology' },
	edubase_prompt_create_exam: { topic: 'Photosynthesis', questions: '6', types: 'choice, numerical' },
	edubase_prompt_create_exam_journey: { topic: 'Photosynthesis', questions: '6' },
	edubase_prompt_copy_exam: { exam: 'Photosynthesis', schedule: 'next Monday' },
	edubase_prompt_assign_class_to_exam: { exam: 'Photosynthesis', class: '9.B' },
	edubase_prompt_summarize_exam_results: { exam: 'Photosynthesis', save: 'yes' },
	edubase_prompt_exam_journey_status: { exam: 'Photosynthesis' },
};

test('instructions keep what matters before the point clients cut them at', async () => {
	/* The limited configuration has to be known even by the clients reading the least */
	for (const [env, pattern] of [[{ EDUBASE_TOOL_SEARCH: 'true' }, /edubase_search_tools/], [{ EDUBASE_READONLY: 'true' }, /read-only mode/], [{ EDUBASE_TOOLSETS: 'tags' }, /not available in this session/]]) {
		const client = await connect(env);
		try {
			assert.match(client.getInstructions().slice(0, BUDGET.instructionsHeadSize), pattern);
		} finally {
			await client.close();
		}
	}

	/* The notices of the modes are added to the instructions, which still have to fit (the notes of the disabled toolsets are left out, so disabling the ones without notes is the longest) */
	for (const env of [{ EDUBASE_TOOL_SEARCH: 'true' }, { EDUBASE_TOOL_SEARCH: 'true', EDUBASE_TOOLSETS: 'questions,quizzes,exams,results,users,classes,organizations,tags,permissions' }, { EDUBASE_TOOL_SEARCH: 'true', EDUBASE_READONLY: 'true' }]) {
		const client = await connect(env);
		try {
			assert.ok(client.getInstructions().length <= BUDGET.instructionsSize, `instructions are ${client.getInstructions().length} characters with ${JSON.stringify(env)}`);
		} finally {
			await client.close();
		}
	}
});

test('prompts are described and only reference existing tools', async () => {
	for (const env of [{}, { EDUBASE_READONLY: 'true' }]) {
		const client = await connect(env);
		try {
			const names = new Set((await listTools(client)).map((tool) => tool.name));
			const { prompts } = await client.listPrompts();
			assert.deepEqual(prompts.map((prompt) => prompt.name).sort(), Object.keys(PROMPT_EXAMPLES).filter((name) => !env.EDUBASE_READONLY || ['edubase_prompt_summarize_exam_results', 'edubase_prompt_exam_journey_status'].includes(name)).sort());
			for (const prompt of prompts) {
				assert.ok(prompt.title, `${prompt.name} has no title`);
				assert.ok((prompt.description || '').length >= BUDGET.descriptionMinLength, `${prompt.name} has a too short description`);
				for (const argument of prompt.arguments || []) {
					assert.ok((argument.description || '').length >= 20, `${prompt.name} argument ${argument.name} has a too short description`);
				}
				const result = await client.getPrompt({ name: prompt.name, arguments: PROMPT_EXAMPLES[prompt.name] });
				const text = result.messages[0].content.text;
				const unknown = [...new Set(text.match(/edubase_[a-z_]+[a-z]/g))].filter((name) => !names.has(name));
				assert.deepEqual(unknown, [], `${prompt.name} references unknown tools`);
			}
		} finally {
			await client.close();
		}
	}

	const client = await connect();
	try {
		await assert.rejects(client.getPrompt({ name: 'edubase_prompt_create_exam', arguments: { topic: 'Photosynthesis', questions: '6', types: 'choice, unknown' } }), /question type/);
		await assert.rejects(client.getPrompt({ name: 'edubase_prompt_create_exam', arguments: { topic: 'Photosynthesis', questions: 'many' } }), /whole number/);
		const types = await client.complete({ ref: { type: 'ref/prompt', name: 'edubase_prompt_create_exam' }, argument: { name: 'types', value: 'choice, mu' } });
		assert.deepEqual(types.completion.values, ['choice, multiple-choice']);
	} finally {
		await client.close();
	}

	const limited = await connect({ EDUBASE_TOOLSETS: 'tags' });
	try {
		assert.equal(limited.getServerCapabilities().prompts, undefined, 'prompts are announced without their toolsets');
	} finally {
		await limited.close();
	}
});

test('prompt arguments suggest the contents of the account', async () => {
	const { api, requests, url } = await startApi({ exams: { exams: [{ exam: 'EXAM1', title: 'Photosynthesis' }, { exam: 'EXAM2', title: 'Photosynthesis retake' }] } });
	const client = await connect({ EDUBASE_API_URL: url });
	try {
		const result = await client.complete({ ref: { type: 'ref/prompt', name: 'edubase_prompt_copy_exam' }, argument: { name: 'exam', value: 'photo' } });
		assert.deepEqual(result.completion.values, ['Photosynthesis', 'Photosynthesis retake']);
		assert.deepEqual(requests.map(({ method, endpoint, query }) => [method, endpoint, query.search]), [['GET', 'exams', 'photo']]);
	} finally {
		await client.close();
		api.close();
	}
});

test('the user is asked with forms if the client supports it', async () => {
	const { api, requests, url } = await startApi();
	const client = await connect({ EDUBASE_API_URL: url }, { elicitation: {} });
	const asked = [];
	let answer = null;
	client.setRequestHandler(ElicitRequestSchema, async (request) => {
		asked.push(request.params);
		return answer;
	});
	try {
		/* Question types with checkboxes */
		answer = { action: 'accept', content: { types: ['numerical', 'order'] } };
		const prompt = await client.getPrompt({ name: 'edubase_prompt_create_exam', arguments: { topic: 'Photosynthesis', questions: '6' } });
		assert.match(prompt.messages[0].content.text, /question types as evenly as the content allows: numerical, order\./);
		assert.equal(asked[0].requestedSchema.properties.types.type, 'array');
		answer = { action: 'cancel' };
		const defaults = await client.getPrompt({ name: 'edubase_prompt_create_exam', arguments: { topic: 'Photosynthesis', questions: '6' } });
		assert.match(defaults.messages[0].content.text, /choice, multiple-choice, true\/false\./);

		/* Confirming the changes that cannot be undone */
		answer = { action: 'accept', content: { confirm: false } };
		const declined = await client.callTool({ name: 'edubase_delete_exam', arguments: { exam: 'EXAM' } });
		assert.ok(declined.isError);
		assert.match(asked[asked.length - 1].message, /exam: EXAM/);
		assert.equal(requests.length, 0, 'the exam was deleted without confirmation');
		answer = { action: 'accept', content: { confirm: true } };
		const confirmed = await client.callTool({ name: 'edubase_delete_exam', arguments: { exam: 'EXAM' } });
		assert.ok(!confirmed.isError, JSON.stringify(confirmed.content));
		assert.deepEqual(requests.map(({ method, endpoint }) => [method, endpoint]), [['DELETE', 'exam']]);

		/* Other changes are not confirmed */
		const count = asked.length;
		await client.callTool({ name: 'edubase_post_exam_users', arguments: { exam: 'EXAM', users: 'USER' } });
		assert.equal(asked.length, count);
	} finally {
		await client.close();
		api.close();
	}
});

test('tool results link to the contents in EduBase', async () => {
	const { api, url, site } = await startApi({ exam: { exam: 'EXAM' }, exams: { exams: [] } });
	const client = await connect({ EDUBASE_API_URL: url });
	try {
		const created = await client.callTool({ name: 'edubase_post_exam', arguments: { title: 'Test', quiz: 'QUIZ', start: '2026-01-01 10:00:00', end: '2026-01-02 10:00:00' } });
		assert.ok(!created.isError, JSON.stringify(created.content));
		assert.deepEqual(JSON.parse(created.content[0].text), { exam: 'EXAM' });
		assert.deepEqual(created.content.filter((item) => item.type == 'resource_link').map((item) => item.uri), [`${site}/exam/manager/EXAM`, `${site}/quiz/manager/QUIZ`]);
		const listed = await client.callTool({ name: 'edubase_get_exams', arguments: {} });
		assert.equal(listed.content.length, 1, 'lists should not get links');
	} finally {
		await client.close();
		api.close();
	}
});

test('reference documents and contents are available as resources', async () => {
	const { api, requests, url } = await startApi({ exam: { exam: 'EXAM', title: 'Photosynthesis' }, 'exam:settings': { exam: 'EXAM' }, exams: { exams: [{ exam: 'EXAM', title: 'Photosynthesis' }] } });
	const client = await connect({ EDUBASE_API_URL: url });
	try {
		const { resources } = await client.listResources();
		assert.ok(resources.some((resource) => resource.uri == 'edubase://reference/questions'));
		assert.ok(resources.some((resource) => resource.uri == 'edubase://exam/EXAM' && resource.name == 'Photosynthesis'));
		const reference = await client.readResource({ uri: 'edubase://reference/exam-journeys' });
		assert.match(reference.contents[0].text, /complete_on/);
		const tool = await client.callTool({ name: 'edubase_mcp_reference', arguments: { reference: 'questions' } });
		assert.match(tool.content[0].text, /multiple-choice/);
		const { resourceTemplates } = await client.listResourceTemplates();
		assert.deepEqual(resourceTemplates.map((template) => template.uriTemplate).sort(), ['edubase://exam/{exam}', 'edubase://quiz/{quiz}']);
		const exam = await client.readResource({ uri: 'edubase://exam/EXAM' });
		assert.deepEqual(JSON.parse(exam.contents[0].text), { exam: { exam: 'EXAM', title: 'Photosynthesis' }, settings: { exam: 'EXAM' } });
		assert.deepEqual(requests.slice(-2).map(({ endpoint, query }) => [endpoint, query.exam]), [['exam', 'EXAM'], ['exam:settings', 'EXAM']]);
	} finally {
		await client.close();
	}

	/* Content resources turned off: only the reference documents remain, and the account is not read */
	const count = requests.length;
	const off = await connect({ EDUBASE_API_URL: url, EDUBASE_CONTENT_RESOURCES: 'false' });
	try {
		assert.deepEqual((await off.listResources()).resources.map((resource) => resource.uri).sort(), ['edubase://reference/exam-journeys', 'edubase://reference/questions']);
		assert.deepEqual((await off.listResourceTemplates()).resourceTemplates, []);
		assert.equal(requests.length, count, 'the account was read');
	} finally {
		await off.close();
		api.close();
	}
});

test('read-only mode only exposes read-only tools', async () => {
	const client = await connect({ EDUBASE_READONLY: 'true' });
	try {
		const tools = await listTools(client);
		assert.ok(tools.length > 0);
		assert.deepEqual(tools.filter((tool) => tool.annotations?.readOnlyHint !== true).map((tool) => tool.name), []);
		assert.ok(tools.some((tool) => tool.name == 'edubase_post_question_export'), 'download link tools should stay available');
		assert.match(client.getInstructions(), /read-only mode/);
	} finally {
		await client.close();
	}
});

test('toolsets limit the tools and reject unknown names', async () => {
	const client = await connect({ EDUBASE_TOOLSETS: 'tags' });
	try {
		const names = (await listTools(client)).map((tool) => tool.name);
		assert.ok(names.includes('edubase_post_content_tag'));
		assert.ok(names.includes('edubase_post_filebin_upload'), 'the files toolset is always enabled');
		assert.ok(!names.some((name) => name.startsWith('edubase_get_exam')), 'tools of disabled toolsets are listed');
	} finally {
		await client.close();
	}

	const child = spawn(process.execPath, [SERVER], { env: { PATH: process.env.PATH, EDUBASE_API_APP: 'app', EDUBASE_API_KEY: 'secret', EDUBASE_TOOLSETS: 'exams,unknown' }, stdio: ['pipe', 'ignore', 'ignore'] });
	const [code] = await once(child, 'exit');
	assert.equal(code, 1, 'unknown toolsets should stop the server');
});

/* Searches of the tool search mode with the tool expected as the best match */
const SEARCH_EXAMPLES = {
	'who am I': 'edubase_get_user_me',
	'list my exams': 'edubase_get_exams',
	'create a new exam': 'edubase_post_exam',
	'add students to an exam': 'edubase_post_exam_users',
	'export exam results to excel': 'edubase_post_exam_results_export',
	'results of a user in an exam': 'edubase_get_exam_results_user',
	'upload an image': 'edubase_post_filebin_upload',
	'add questions to a quiz set': 'edubase_post_quiz_questions',
	'list quizzes': 'edubase_get_quizes',
	'members of a class': 'edubase_get_class_members',
	'organization departments': 'edubase_get_organization_departments',
	'delete an exam': 'edubase_delete_exam',
	'change exam time limit': 'edubase_post_exam_settings',
	'give a teacher permission to an exam': 'edubase_post_content_permission',
	'generate exam accounts': 'edubase_post_exam_users_generate',
	'start a new round': 'edubase_post_exam_round',
	'publish journey': 'edubase_post_exam_journey_publish',
	'create webhook': 'edubase_post_organization_webhook',
	'rotate api keys': 'edubase_post_integration_keys',
	'reschedule exam': 'edubase_patch_exam',
	'pause the exam': 'edubase_post_exam_status',
	'job roles': 'edubase_get_organization_jobs',
	'transfer exam to another owner': 'edubase_post_content_transfer',
};

test('tool search mode lists a few tools and finds the rest', async () => {
	const all = await connect();
	const client = await connect({ EDUBASE_TOOL_SEARCH: 'true' });
	const search = async (args) => {
		const result = await client.callTool({ name: 'edubase_search_tools', arguments: args });
		assert.ok(!result.isError, JSON.stringify(result.content));
		return { ...result.structuredContent, text: result.content[0].text };
	};
	try {
		/* The list is small and never changes */
		const tools = await listTools(client);
		const listed = tools.map((tool) => tool.name);
		const size = JSON.stringify(tools).length;
		assert.ok(tools.length <= BUDGET.searchToolsCount, `${tools.length} tools are listed`);
		assert.ok(size <= BUDGET.searchToolsListSize, `tool list is ${size} characters`);
		for (const name of ['edubase_search_tools', 'edubase_execute_read', 'edubase_execute_write', 'edubase_execute_destructive', 'edubase_get_user_me', 'edubase_get_exams']) {
			assert.ok(listed.includes(name), `${name} is not listed`);
		}
		assert.ok(!listed.includes('edubase_post_exam'));
		assert.equal(tools.find((tool) => tool.name == 'edubase_execute_read').annotations.readOnlyHint, true);
		assert.equal(tools.find((tool) => tool.name == 'edubase_execute_write').annotations.destructiveHint, false);
		assert.equal(tools.find((tool) => tool.name == 'edubase_execute_destructive').annotations.destructiveHint, true);

		/* Every tool of the full list can be found by its name, with its input schema and the execute tool of its risk */
		const fixed = new Set(['edubase_mcp_reference', 'edubase_mcp_server_version', 'edubase_mcp_server_api', 'edubase_filebin']);
		for (const tool of (await listTools(all)).filter((tool) => !fixed.has(tool.name))) {
			const found = await search({ query: tool.name });
			assert.deepEqual(found.tools.map((item) => item.name), [tool.name]);
			assert.equal(found.tools[0].description, tool.description);
			assert.deepEqual(found.tools[0].input.properties ?? {}, tool.inputSchema.properties ?? {}, `${tool.name} has a different input schema`);
			assert.deepEqual(found.tools[0].input.required ?? [], tool.inputSchema.required ?? []);
			const expected = tool.annotations.readOnlyHint ? ['edubase_execute_read'] : (tool.annotations.destructiveHint ? ['edubase_execute_destructive'] : ['edubase_execute_write', 'edubase_execute_destructive']);
			assert.ok(expected.includes(found.tools[0].execute), `${tool.name} is run with ${found.tools[0].execute}`);
		}
		for (const name of ['edubase_post_content_transfer', 'edubase_post_exam_round', 'edubase_post_integration_keys']) {
			assert.equal((await search({ query: name })).tools[0].execute, 'edubase_execute_destructive', `${name} cannot be undone`);
		}

		/* Keywords find the tool of the task, within a size the model can afford */
		for (const [query, expected] of Object.entries(SEARCH_EXAMPLES)) {
			const found = await search({ query });
			assert.equal(found.tools[0].name, expected, `"${query}" finds ${found.tools.map((item) => item.name).join(', ')}`);
			assert.ok(found.tools.length <= 5);
			assert.ok(found.text.length <= BUDGET.searchResultSize, `the result of "${query}" is ${found.text.length} characters`);
		}

		/* Toolsets narrow the search, and list their tools without a query */
		const metrics = await search({ toolset: 'metrics' });
		assert.deepEqual(metrics.tools.map((item) => item.name), ['edubase_post_metrics_custom']);
		const classes = await search({ query: 'members', toolset: 'classes', limit: 2 });
		assert.equal(classes.tools.length, 2);
		assert.ok([...classes.tools.map((item) => item.name), ...classes.more].every((name) => name.includes('class')));
		assert.ok(classes.more.length > 0);

		/* Nothing found: what to do next */
		const nothing = await search({ query: 'xyzzy' });
		assert.deepEqual(nothing.tools, []);
		assert.match(nothing.text, /No EduBase tool matches.*organizations/);

		/* Prompts name tools that are not listed */
		const prompt = await client.getPrompt({ name: 'edubase_prompt_copy_exam', arguments: PROMPT_EXAMPLES.edubase_prompt_copy_exam });
		assert.match(prompt.messages[0].content.text, /^The tools named below are not listed.*edubase_search_tools/);
	} finally {
		await all.close();
		await client.close();
	}

	/* Read-only mode and toolsets apply to the searched tools as well */
	const limited = await connect({ EDUBASE_TOOL_SEARCH: 'true', EDUBASE_READONLY: 'true', EDUBASE_TOOLSETS: 'exams' });
	try {
		const listed = (await listTools(limited)).map((tool) => tool.name);
		assert.ok(listed.includes('edubase_execute_read'));
		assert.ok(!listed.includes('edubase_execute_write') && !listed.includes('edubase_execute_destructive') && !listed.includes('edubase_get_quizes'));
		const found = await limited.callTool({ name: 'edubase_search_tools', arguments: { query: 'exam users quiz' } });
		const names = [...found.structuredContent.tools.map((item) => item.name), ...(found.structuredContent.more || [])];
		assert.ok(names.includes('edubase_get_exam_users'));
		assert.ok(names.every((name) => name.startsWith('edubase_get_exam') || name == 'edubase_post_exam_results_export' || name == 'edubase_post_exam_report' || name == 'edubase_post_filebin_upload'), names.join(', '));
		const refused = await limited.callTool({ name: 'edubase_execute_read', arguments: { tool: 'edubase_post_exam_users', arguments: { exam: 'EXAM', users: 'USER' } } });
		assert.ok(refused.isError);
		assert.match(refused.content[0].text, /Unknown tool.*read-only mode/);
	} finally {
		await limited.close();
	}
});

test('tool search mode runs the tools with the execute tool of their risk', async () => {
	const { api, requests, url, site } = await startApi({ 'exam': { exam: 'EXAM', name: 'Photosynthesis' }, 'exams': { exams: [{ exam: 'EXAM', title: 'Photosynthesis', active: true }] } });
	const client = await connect({ EDUBASE_API_URL: url, EDUBASE_TOOL_SEARCH: 'true' }, { elicitation: {} });
	const asked = [];
	let answer = { action: 'accept', content: { confirm: true } };
	client.setRequestHandler(ElicitRequestSchema, async (request) => {
		asked.push(request.params);
		return answer;
	});
	const sent = () => requests.map(({ method, endpoint }) => `${method} ${endpoint}`);
	try {
		/* Reading: the response of the API as text, with the link of the content */
		const read = await client.callTool({ name: 'edubase_execute_read', arguments: { tool: 'edubase_get_exam', arguments: { exam: 'EXAM' } } });
		assert.ok(!read.isError, JSON.stringify(read.content));
		assert.deepEqual(JSON.parse(read.content[0].text), { exam: 'EXAM', name: 'Photosynthesis' });
		assert.equal(read.structuredContent, undefined);
		assert.ok(read.content.some((item) => item.type == 'resource_link' && item.uri.startsWith(site)), JSON.stringify(read.content));
		assert.deepEqual(requests[0].query, { exam: 'EXAM' });

		/* Writing: arguments are sent as the listed tool would send them (routed by the content type here) */
		const written = await client.callTool({ name: 'edubase_execute_write', arguments: { tool: 'edubase_post_content_tag', arguments: { type: 'exam', content: 'EXAM', tag: 'TAG' } } });
		assert.ok(!written.isError, JSON.stringify(written.content));
		assert.deepEqual(sent(), ['GET exam', 'POST exam:tag']);
		assert.deepEqual(requests[1].body, { exam: 'EXAM', tag: 'TAG' });

		/* Tools without arguments, and core tools called directly */
		assert.ok(!(await client.callTool({ name: 'edubase_execute_read', arguments: { tool: 'edubase_get_user_me' } })).isError);
		assert.ok(!(await client.callTool({ name: 'edubase_get_exams', arguments: { search: 'photo' } })).isError);
		assert.deepEqual(sent().slice(2), ['GET user:me', 'GET exams']);

		/* A tool of another risk tier is refused, so the annotations of the execute tools hold */
		const count = requests.length;
		for (const [execute, tool, expected] of [['edubase_execute_read', 'edubase_post_exam_users', 'edubase_execute_write'], ['edubase_execute_write', 'edubase_delete_exam', 'edubase_execute_destructive'], ['edubase_execute_write', 'edubase_post_exam_round', 'edubase_execute_destructive'], ['edubase_execute_destructive', 'edubase_get_exam', 'edubase_execute_read']]) {
			const refused = await client.callTool({ name: execute, arguments: { tool, arguments: { exam: 'EXAM', users: 'USER' } } });
			assert.ok(refused.isError);
			assert.match(refused.content[0].text, new RegExp(`${tool} has to be run with ${expected}`));
		}

		/* Unknown tools and invalid arguments are explained, nothing is sent */
		const unknown = await client.callTool({ name: 'edubase_execute_read', arguments: { tool: 'edubase_get_exam_members', arguments: { exam: 'EXAM' } } });
		assert.ok(unknown.isError);
		assert.match(unknown.content[0].text, /Unknown tool: edubase_get_exam_members\. Similar tools: .*edubase_get_exam_users/);
		const invalid = await client.callTool({ name: 'edubase_execute_write', arguments: { tool: 'edubase_post_exam_users', arguments: { exam: 'EXAM' } } });
		assert.ok(invalid.isError);
		assert.match(invalid.content[0].text, /Invalid arguments for edubase_post_exam_users[\s\S]*users[\s\S]*edubase_search_tools/);
		assert.equal(requests.length, count);

		/* Changes that cannot be undone are confirmed by the user */
		answer = { action: 'accept', content: { confirm: false } };
		const declined = await client.callTool({ name: 'edubase_execute_destructive', arguments: { tool: 'edubase_delete_exam', arguments: { exam: 'EXAM' } } });
		assert.ok(declined.isError);
		assert.match(asked[asked.length - 1].message, /exam: EXAM/);
		assert.equal(requests.length, count, 'the exam was deleted without confirmation');
		answer = { action: 'accept', content: { confirm: true } };
		const deleted = await client.callTool({ name: 'edubase_execute_destructive', arguments: { tool: 'edubase_delete_exam', arguments: { exam: 'EXAM' } } });
		assert.ok(!deleted.isError, JSON.stringify(deleted.content));
		assert.deepEqual(sent().slice(count), ['DELETE exam']);
	} finally {
		await client.close();
		api.close();
	}

	/* Calls changing nothing are plain successes here, as the execute tools have no output schema */
	const unchanged = createServer((req, res) => {
		req.resume();
		req.on('end', () => res.writeHead(304).end());
	});
	unchanged.listen(0, '127.0.0.1');
	await once(unchanged, 'listening');
	const other = await connect({ EDUBASE_API_URL: `http://127.0.0.1:${unchanged.address().port}/api`, EDUBASE_TOOL_SEARCH: 'true' });
	try {
		const result = await other.callTool({ name: 'edubase_execute_write', arguments: { tool: 'edubase_post_exam_settings', arguments: { exam: 'EXAM', archive: true } } });
		assert.ok(!result.isError, JSON.stringify(result.content));
		assert.match(result.content[0].text, /Nothing was changed/);
	} finally {
		await other.close();
		unchanged.close();
	}
});

test('the removed dynamic toolsets mode is reported at startup', async () => {
	const child = spawn(process.execPath, [SERVER], { env: { PATH: process.env.PATH, EDUBASE_API_URL: 'http://127.0.0.1:9/api', EDUBASE_API_APP: 'app', EDUBASE_API_KEY: 'secret', EDUBASE_DYNAMIC_TOOLSETS: 'true' }, stdio: ['pipe', 'ignore', 'pipe'] });
	let output = '';
	child.stderr.on('data', (chunk) => output += chunk);
	try {
		for (let i = 0; i < 50 && !output.includes('listening'); i++) {
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		assert.match(output, /EDUBASE_DYNAMIC_TOOLSETS is not supported anymore.*EDUBASE_TOOL_SEARCH/);
	} finally {
		child.kill();
	}
});

test('content tools are routed to the endpoint of the content type', async () => {
	/* Fake EduBase API recording the requests */
	const requests = [];
	const api = createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => body += chunk);
		req.on('end', () => {
			requests.push({ method: req.method, url: req.url, body: body ? JSON.parse(body) : null });
			res.setHeader('Content-Type', 'application/json');
			res.end(JSON.stringify({ tag: 'TAG', content: { type: 'exam', code: 'EXAM', id: null }, success: true }));
		});
	});
	api.listen(0, '127.0.0.1');
	await once(api, 'listening');
	const client = await connect({ EDUBASE_API_URL: `http://127.0.0.1:${api.address().port}/api` });
	try {
		const result = await client.callTool({ name: 'edubase_post_content_tag', arguments: { type: 'exam', content: 'EXAM', tag: 'TAG' } });
		assert.ok(!result.isError, JSON.stringify(result.content));
		assert.equal(requests.length, 1);
		assert.equal(requests[0].method, 'POST');
		assert.equal(requests[0].url, '/api/exam:tag');
		assert.deepEqual(requests[0].body, { exam: 'EXAM', tag: 'TAG' });
	} finally {
		await client.close();
		api.close();
	}
});

test('tools with an empty output schema return structured content', async () => {
	/* Fake EduBase API answering with an empty body (like PATCH /exam) or with an object */
	let body = '';
	const api = createServer((req, res) => {
		req.resume();
		req.on('end', () => {
			res.setHeader('Content-Type', 'application/json');
			res.end(body);
		});
	});
	api.listen(0, '127.0.0.1');
	await once(api, 'listening');
	const client = await connect({ EDUBASE_API_URL: `http://127.0.0.1:${api.address().port}/api` });
	try {
		for (body of ['', '{"exam":"EXAM"}']) {
			const result = await client.callTool({ name: 'edubase_patch_exam', arguments: { exam: 'EXAM', end: '2028-01-31 22:59:00' } });
			assert.ok(!result.isError, JSON.stringify(result.content));
			assert.deepEqual(result.structuredContent, {});
		}
	} finally {
		await client.close();
		api.close();
	}
});

test('calls changing nothing are not failures, and failed calls carry the error code of the API', async () => {
	/* Fake EduBase API answering with the given status and headers */
	let answer = { status: 304, headers: {}, body: '' };
	const api = createServer((req, res) => {
		req.resume();
		req.on('end', () => {
			res.writeHead(answer.status, { 'Content-Type': 'application/json', ...answer.headers });
			res.end(answer.body);
		});
	});
	api.listen(0, '127.0.0.1');
	await once(api, 'listening');
	const client = await connect({ EDUBASE_API_URL: `http://127.0.0.1:${api.address().port}/api` });
	const plain = await connect({ EDUBASE_API_URL: `http://127.0.0.1:${api.address().port}/api`, EDUBASE_OUTPUT_SCHEMAS: 'off' });
	try {
		/* Tool without output: a success */
		const unchanged = await client.callTool({ name: 'edubase_patch_exam', arguments: { exam: 'EXAM', end: '2028-01-31 22:59:00' } });
		assert.ok(!unchanged.isError, JSON.stringify(unchanged.content));
		assert.match(unchanged.content[0].text, /Nothing was changed/);
		assert.deepEqual(unchanged.structuredContent, {});

		/* Tool with an output schema: the SDK needs the error flag for a result without structured content, the text says it is not a failure */
		const described = await client.callTool({ name: 'edubase_post_exam_settings', arguments: { exam: 'EXAM', archive: true } });
		assert.match(described.content[0].text, /Nothing was changed.*not a failure/);
		const undescribed = await plain.callTool({ name: 'edubase_post_exam_settings', arguments: { exam: 'EXAM', archive: true } });
		assert.ok(!undescribed.isError, JSON.stringify(undescribed.content));
		assert.match(undescribed.content[0].text, /Nothing was changed/);

		/* Failed call: error message and error code */
		answer = { status: 403, headers: { 'EduBase-API-Error': 'Exam is locked', 'EduBase-API-Error-Code': 'EXAM_LOCKED' }, body: '' };
		const failed = await client.callTool({ name: 'edubase_patch_exam', arguments: { exam: 'EXAM', end: '2028-01-31 22:59:00' } });
		assert.ok(failed.isError);
		assert.match(failed.content[0].text, /403.*Exam is locked, code: EXAM_LOCKED/);

		/* Call denied by the policy of the integration: nothing to retry */
		answer = { status: 406, headers: { 'EduBase-API-Error': 'Denied by policy', 'EduBase-API-Error-Code': 'CANNOT_PERFORM_ACTION' }, body: '' };
		const denied = await client.callTool({ name: 'edubase_get_user_search', arguments: { query: 'emma.smith@example.com' } });
		assert.ok(denied.isError);
		assert.match(denied.content[0].text, /Denied by policy.*Do not retry/);
	} finally {
		await client.close();
		await plain.close();
		api.close();
	}
});

test('output schemas accept the documented variants of the responses', async () => {
	/* Responses that used to fail the validation of the structured content */
	const { api, url } = await startApi({
		'user:login': { user: 'USER', url: 'https://www.edubase.net/page/login?user=x', valid: '2027-01-18' },
		'exam:results:user': { results: [{ play: 'PLAY', user: 'USER', time_start: '2027-01-11 09:00:00', time_end: null, questions_total: 10, questions_correct: 0, points_total: 10, points_correct: 0, attempt: 1, valid: true, successful: null }] },
		'quiz:settings': { quiz: 'QUIZ', shuffle: true, timelimit: null, roundtime: null, grading: 'PRESET', grading_threshold: 62.5 },
		'metrics:custom': { metric: 'onboarded_employees', value: 42 },
		'question': { question: 'QUESTION' },
	});
	const client = await connect({ EDUBASE_API_URL: url });
	try {
		for (const [name, args] of [
			['edubase_post_user_login', { user: 'USER' }],
			['edubase_get_exam_results_user', { exam: 'EXAM', user: 'USER' }],
			['edubase_get_quiz_settings', { quiz: 'QUIZ' }],
			['edubase_post_metrics_custom', { metric: 'onboarded_employees', value: '+1' }],
		]) {
			const result = await client.callTool({ name, arguments: args });
			assert.ok(!result.isError, `${name}: ${JSON.stringify(result.content)}`);
		}

		/* Questions without a correct answer (free-text, file, reading) can be posted */
		const question = await client.callTool({ name: 'edubase_post_question', arguments: { id: 'essay-1', type: 'free-text', content: 'Describe photosynthesis.', ai: true } });
		assert.ok(!question.isError, JSON.stringify(question.content));
	} finally {
		await client.close();
		api.close();
	}
});

/* Start the server with Streamable HTTP transport */
async function startHttp(env = {}) {
	const port = 20000 + Math.floor(Math.random() * 20000);
	const child = spawn(process.execPath, [SERVER], { env: { PATH: process.env.PATH, EDUBASE_STREAMABLE_HTTP_MODE: 'true', EDUBASE_HTTP_PORT: String(port), ...env }, stdio: 'ignore' });
	const base = `http://127.0.0.1:${port}`;
	for (let i = 0; i < 50; i++) {
		try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* Not listening yet */ }
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	const initialize = (query, headers = {}) => fetch(`${base}/mcp${query}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', ...headers },
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } } }),
	});
	return { child, base, initialize };
}

test('HTTP mode ignores provider configuration unless the provider is enabled', async () => {
	const { child, initialize } = await startHttp();
	try {
		const response = await initialize('?config=not-json');
		assert.equal(response.status, 200);
		await response.text();
	} finally {
		child.kill();
	}
});

test('HTTP mode rejects invalid Smithery configuration and applies session options', async () => {
	const { child, base, initialize } = await startHttp({ EDUBASE_CONFIG_PROVIDERS: 'smithery' });
	try {

		const invalid = await initialize('?config=not-json');
		assert.equal(invalid.status, 400);
		assert.match((await invalid.json()).error.message, /config/);

		const unknown = await initialize('?toolsets=unknown');
		assert.equal(unknown.status, 400);

		const config = Buffer.from(JSON.stringify({ edubaseToolsets: 'metrics', edubaseReadOnly: false })).toString('base64');
		const valid = await initialize(`?config=${encodeURIComponent(config)}`);
		assert.equal(valid.status, 200);
		const session = valid.headers.get('mcp-session-id');
		await valid.text();
		const list = await fetch(`${base}/mcp?config=${encodeURIComponent(config)}`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'mcp-session-id': session },
			body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
		});
		const data = (await list.text()).split('\n').find((line) => line.startsWith('data: '));
		const names = JSON.parse(data.slice(6)).result.tools.map((tool) => tool.name);
		assert.ok(names.includes('edubase_post_metrics_custom'));
		assert.ok(!names.includes('edubase_get_exams'));

		/* Tool search mode is turned on by the session configuration, a header or a query parameter */
		const listNames = async (query, headers = {}) => {
			const response = await initialize(query, headers);
			const id = response.headers.get('mcp-session-id');
			await response.text();
			const tools = await fetch(`${base}/mcp${query}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'mcp-session-id': id, ...headers },
				body: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/list' }),
			});
			const line = (await tools.text()).split('\n').find((line) => line.startsWith('data: '));
			return JSON.parse(line.slice(6)).result.tools.map((tool) => tool.name);
		};
		for (const [query, headers] of [[`?config=${encodeURIComponent(Buffer.from(JSON.stringify({ edubaseToolSearch: true })).toString('base64'))}`, {}], ['?tool_search=true', {}], ['', { 'EduBase-Mcp-Tool-Search': 'true' }]]) {
			const searched = await listNames(query, headers);
			assert.ok(searched.includes('edubase_search_tools') && !searched.includes('edubase_post_exam'), `tool search mode is not applied with ${query || JSON.stringify(headers)}`);
		}
		assert.ok(!(await listNames('')).includes('edubase_search_tools'));

		/* Content resources are turned off by the session configuration */
		const listTemplates = async (sessionConfig) => {
			const query = `?config=${encodeURIComponent(Buffer.from(JSON.stringify(sessionConfig)).toString('base64'))}`;
			const response = await initialize(query);
			const id = response.headers.get('mcp-session-id');
			await response.text();
			const templates = await fetch(`${base}/mcp${query}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'mcp-session-id': id },
				body: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'resources/templates/list' }),
			});
			const line = (await templates.text()).split('\n').find((line) => line.startsWith('data: '));
			return JSON.parse(line.slice(6)).result.resourceTemplates.map((template) => template.uriTemplate);
		};
		assert.deepEqual(await listTemplates({ edubaseToolsets: 'exams' }), ['edubase://exam/{exam}']);
		assert.deepEqual(await listTemplates({ edubaseToolsets: 'exams', edubaseContentResources: false }), []);
	} finally {
		child.kill();
	}
});
