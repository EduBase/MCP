import * as z from 'zod/v4';
import { EDUBASE_TOOLS_CONFIRM, EduBaseApiToolWithToolset } from "./tools.js";
import { getToolsetSummary } from "./instructions.js";

/*
# Tool search mode

Clients without their own tool search put every listed tool into the context of the model. In tool search mode the API tools are
not listed: the model finds them with edubase_search_tools (which returns their descriptions and input schemas) and runs them with
one of the execute tools. The tool list is static, so it works with every client and does not depend on list change notifications.

The execute tools are split by risk (read, write, destructive), so clients can still ask the user to approve changes, and allow
reading without asking, based on the annotations of the tool being called.

The tools most sessions start with (who the user is, and the lists returning the identification strings everything else needs) stay
listed, so they do not cost a search.
*/

/* Tools listed directly in tool search mode as well (if their toolset is enabled) */
export const EDUBASE_SEARCH_CORE_TOOLS = ['edubase_get_user_me', 'edubase_get_questions', 'edubase_get_quizes', 'edubase_get_exams', 'edubase_get_classes', 'edubase_get_organizations'];

/* Size of a search result with full tool details (characters, the first match is always detailed) */
export const EDUBASE_SEARCH_RESULT_BUDGET = 12_000;

/* Risk tiers of the tools, each with its own execute tool */
export const EDUBASE_TOOL_TIERS = ['read', 'write', 'destructive'] as const;
export type EduBaseToolTier = typeof EDUBASE_TOOL_TIERS[number];
export const EDUBASE_SEARCH_TOOL = 'edubase_search_tools';
export function getExecuteToolName(tier: EduBaseToolTier): string {
	return `edubase_execute_${tier}`;
}
export function getToolTier(tool: EduBaseApiToolWithToolset): EduBaseToolTier {
	if (tool.annotations?.readOnlyHint === true) {
		return 'read';
	}
	/* Deletions, and the other changes that cannot be undone */
	return (tool.annotations?.destructiveHint === true || EDUBASE_TOOLS_CONFIRM.has(tool.name)) ? 'destructive' : 'write';
}

/* Words carrying no meaning in a search */
const STOP_WORDS = new Set(['a', 'an', 'the', 'of', 'to', 'for', 'in', 'on', 'at', 'by', 'and', 'or', 'with', 'from', 'into', 'my', 'our', 'all', 'is', 'are', 'am', 'it', 'its', 'this', 'that', 'how', 'do', 'can', 'edubase', 'tool', 'tools']);

/* Words of the users mapped to the words of the tools (the tools are named after HTTP methods and API endpoints) */
const METHODS = new Set(['get', 'post', 'patch', 'put', 'delete']);
const SYNONYMS: Record<string, string[]> = {
	list: ['get'], find: ['get', 'search'], show: ['get'], read: ['get'], view: ['get'], fetch: ['get'], check: ['get'], lookup: ['get', 'search'], see: ['get'], who: ['get', 'me'], i: ['me'], whoami: ['get', 'me'], myself: ['me'], current: ['me'],
	create: ['post'], add: ['post'], new: ['post'], make: ['post'], assign: ['post'], generate: ['post'], publish: ['post'], set: ['post'], enroll: ['post', 'member', 'user'], invite: ['post', 'member', 'user'],
	update: ['patch', 'post', 'put'], change: ['patch', 'post', 'put'], edit: ['patch', 'post', 'put'], modify: ['patch', 'post', 'put'], rename: ['patch'], configure: ['post', 'setting'], schedule: ['post', 'patch', 'exam'], reschedule: ['patch', 'exam'], move: ['patch'],
	copy: ['put', 'patch', 'post'], duplicate: ['put', 'post'], clone: ['put', 'post'],
	remove: ['delete'], archive: ['delete'], unassign: ['delete'], revoke: ['delete'], erase: ['delete'],
	student: ['user'], examinee: ['user'], learner: ['user'], participant: ['user'], employee: ['user', 'member'], teacher: ['user'], account: ['user'], people: ['user', 'member'], person: ['user'], profile: ['user'],
	score: ['result'], grade: ['result', 'grading'], mark: ['result', 'grading'], attempt: ['result', 'play'], outcome: ['result'], performance: ['result', 'report'], statistic: ['report'], analytic: ['report'], download: ['export', 'report'],
	test: ['exam', 'quiz'], assessment: ['exam'], survey: ['exam'], homework: ['exam'], championship: ['exam'], task: ['question'], item: ['question'], questionnaire: ['quiz'],
	diploma: ['certificate'], cert: ['certificate'], badge: ['certificate'],
	course: ['class'], cohort: ['class'], enrollment: ['member'], membership: ['member'], member: ['user'], user: ['member'],
	company: ['organization'], org: ['organization'], unit: ['department'], team: ['department'], division: ['department'], role: ['job', 'permission'], position: ['job'], competence: ['competency'], training: ['competency', 'compliance'],
	hook: ['webhook'], callback: ['webhook'], secret: ['key', 'integration'], lms: ['integration'], lti: ['integration'], scim: ['integration'], api: ['integration'],
	access: ['permission'], share: ['permission'], right: ['permission'], owner: ['transfer'], ownership: ['transfer'],
	label: ['tag'], category: ['tag'],
	path: ['journey'], pathway: ['journey'], flow: ['journey'],
	file: ['filebin', 'upload'], image: ['filebin', 'upload'], attachment: ['filebin', 'upload'], picture: ['filebin', 'upload'], logo: ['branding'], cover: ['branding'], color: ['branding'],
	link: ['login', 'autologin'], password: ['login', 'user'], signin: ['login'], pin: ['autologin'],
	deadline: ['setting', 'exam'], timelimit: ['setting'], time: ['setting'], date: ['exam'], reopen: ['post', 'round', 'status'], restart: ['post', 'round'], pause: ['post', 'status'], resume: ['post', 'status'], close: ['post', 'status'], open: ['post', 'status'],
	form: ['field'],
};

/* Words of a text in their base form, with whether they were in plural (Quiz sets are spelled quizes in the tool names) */
function getWords(text: string): { word: string; plural: boolean }[] {
	return text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 0).map((word) => {
		if (/^quiz+es$/.test(word)) return { word: 'quiz', plural: true };
		if (word.length > 4 && word.endsWith('ies')) return { word: word.slice(0, -3) + 'y', plural: true };
		if (word.length > 4 && /(ss|x|ch|sh)es$/.test(word)) return { word: word.slice(0, -2), plural: true };
		if (word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word)) return { word: word.slice(0, -1), plural: true };
		return { word, plural: false };
	});
}
function getWordSet(text: string): Set<string> {
	return new Set(getWords(text).map((item) => item.word));
}

/* Searchable words of a tool, by where they come from (plural: the words of the name in plural, these tools list the contents instead of handling one) */
type EduBaseToolIndex = { method: string; name: Set<string>; plural: Set<string>; title: Set<string>; description: Set<string>; toolset: Set<string> };
const toolIndexes = new Map<string, EduBaseToolIndex>();
function getToolIndex(tool: EduBaseApiToolWithToolset): EduBaseToolIndex {
	let index = toolIndexes.get(tool.name);
	if (!index) {
		const [ , method, ...endpoint ] = tool.name.split('_');
		const name = getWords(endpoint.join(' '));
		index = {
			method: method,
			name: new Set(name.map((item) => item.word)),
			plural: new Set(name.filter((item) => item.plural).map((item) => item.word)),
			title: getWordSet(tool.annotations?.title || ''),
			description: getWordSet(tool.description || ''),
			toolset: getWordSet(`${tool.toolset} ${getToolsetSummary(tool.toolset)}`),
		};
		toolIndexes.set(tool.name, index);
	}
	return index;
}

/* Rank the tools for a query: keywords in any order, or tool names (everything matches an empty query, in the order of the toolsets) */
export function searchTools(tools: EduBaseApiToolWithToolset[], query: string): EduBaseApiToolWithToolset[] {
	const named: string[] = query.toLowerCase().match(/edubase_[a-z_]+[a-z]/g) || [];
	const words = getWords(query.toLowerCase().replace(/edubase_[a-z_]+[a-z]/g, ' ')).filter((item, position, items) => !STOP_WORDS.has(item.word) && items.findIndex((other) => other.word == item.word) == position);
	if (named.length == 0 && words.length == 0) {
		return tools;
	}
	return tools.map((tool, position) => {
		const index = getToolIndex(tool);
		let score = named.includes(tool.name) ? 1000 - named.indexOf(tool.name) : 0;
		let matched = 0;
		for (const { word, plural } of words) {
			/* The word itself counts in full, the words it stands for count less */
			let best = 0;
			for (const [candidate, weight] of [[word, 1], ...(SYNONYMS[word] || []).filter((synonym) => synonym != word && !METHODS.has(synonym)).map((synonym) => [synonym, 0.7])] as [string, number][]) {
				let points = 0;
				if (index.name.has(candidate)) {
					/* Plural words ask for the tools listing the contents, singular ones for the tools handling one (less surely, as they also describe the content of the listed things) */
					points += 6 + (index.plural.has(candidate) ? (plural ? 2 : 0) : (plural ? 0 : 0.5));
				}
				if (index.title.has(candidate)) points += 3;
				else if (index.description.has(candidate)) points += 2;
				if (index.toolset.has(candidate)) points += 1;
				best = Math.max(best, points * weight);
			}
			/* A verb tells little alone, but it picks the right tool of an endpoint (the first method it stands for is the most likely one) */
			const methods = METHODS.has(word) ? [word] : (SYNONYMS[word] || []).filter((synonym) => METHODS.has(synonym));
			if (methods.includes(index.method)) {
				best += (methods[0] == index.method) ? 3 : 2;
			}
			if (best > 0) {
				matched++;
			}
			score += best;
		}
		/* Tools matching more of the query come first, shorter names (the tools of the content itself) break the ties */
		score += (words.length > 0 ? (matched / words.length) * 6 : 0) - index.name.size * 0.5;
		return { tool, score, relevant: named.includes(tool.name) || (matched > 0 && (named.length == 0 || matched == words.length)), position };
	}).filter((item) => item.relevant).sort((a, b) => (b.score - a.score) || (a.position - b.position)).map((item) => item.tool);
}

/* Everything needed to call a tool: its description, input schema (as JSON Schema) and the execute tool running it */
export function describeTool(tool: EduBaseApiToolWithToolset): { name: string; description: string; execute: string; input: Record<string, unknown> } {
	const { $schema, ...input } = z.toJSONSchema(tool.inputSchema as z.ZodType, { io: 'input' }) as Record<string, unknown>;
	return {
		name: tool.name,
		description: tool.description || '',
		execute: getExecuteToolName(getToolTier(tool)),
		input: input,
	};
}
