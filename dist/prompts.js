import { EDUBASE_SEARCH_TOOL } from "./search.js";
import { EDUBASE_QUESTION_TYPE_CHOICES } from "./prompts/common.js";
import { getQuestionPrompts } from "./prompts/questions.js";
import { getExamPrompts } from "./prompts/exams.js";
/* Prompt definitions */
export function getPrompts(context) {
    return [
        ...getQuestionPrompts(context),
        ...getExamPrompts(context),
    ];
}
/* Prompts usable with the configuration (only the prompts marked as read-only in read-only mode) */
export function selectPrompts(toolsets, readOnly, context) {
    return getPrompts(context).filter((prompt) => (!readOnly || prompt.readOnly) && prompt.toolsets.every((toolset) => toolsets.includes(toolset)));
}
async function askQuestionTypes(elicit) {
    const answer = await elicit('Which question types should be used?', {
        types: {
            type: 'array',
            title: 'Question types',
            description: 'The questions are spread across the selected types.',
            minItems: 1,
            items: { anyOf: EDUBASE_QUESTION_TYPE_CHOICES },
            default: ['choice', 'multiple-choice', 'true/false'],
        },
    }, ['types']);
    const types = answer?.types;
    return (Array.isArray(types) && types.length > 0) ? types.join(', ') : null;
}
/* Prompt message (in tool search mode the tools named by the prompt have to be looked up first) */
export async function getPromptResult(prompt, args, options) {
    if (prompt.askQuestionTypes && !(args.types || '').trim() && options.elicit) {
        args = { ...args, types: (await askQuestionTypes(options.elicit)) ?? undefined };
    }
    const text = (options.search ? `The tools named below are not listed: look each of them up by its name with ${EDUBASE_SEARCH_TOOL}, then run it with the execute tool the search returns.\n\n` : '') + prompt.text(args, { readOnly: options.readOnly });
    return {
        description: prompt.description,
        messages: [{ role: 'user', content: { type: 'text', text } }],
    };
}
