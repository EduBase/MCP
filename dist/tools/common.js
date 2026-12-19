import * as z from 'zod/v4';
export const EDUBASE_API_TOOLS_COMMON = [
    // POST /filebin:upload - Generate upload link for a temporary file storage
    {
        name: 'edubase_post_filebin_upload',
        description: "Generate an upload link for the temporary file storage (filebin). Returns the filebin identifier, the upload link, its expiration and the maximum file size. Upload the file with edubase_filebin, then reference the filebin identifier (optionally prefixed with filebin:) in the fields accepting files: question images, attachments and audio, exam branding images, and the signature, stamp and logo images of exam certificates. Only the uploading user can use the file. A previous valid link is returned unless force is set.",
        inputSchema: z.object({
            type: z.enum(['IMAGE', 'AUDIO', 'SCORM', 'FILE']).describe('type of file to be uploaded (IMAGE/AUDIO/SCORM/FILE)'),
            force: z.boolean().optional().describe('force new link for another file even if a previous valid link exists'),
        }),
        outputSchema: z.object({
            id: z.string().describe('external unique filebin identifier for the uploaded file'),
            url: z.url().describe('upload link for the file'),
            valid: z.string().describe('date of link expiration (usable until the end of the day)'),
            limit: z.number().int().describe('maximum file size in bytes'),
        }),
    },
    // DELETE /filebin:upload - Delete an uploaded file and/or temporary file upload link
    {
        name: 'edubase_delete_filebin_upload',
        description: "Delete an uploaded temporary file and/or its upload link, identified by the filebin identifier returned by edubase_post_filebin_upload.",
        inputSchema: z.object({
            id: z.string().describe('external unique filebin identifier of the uploaded file or temporary file upload link'),
        }),
        outputSchema: z.object({}).optional(),
    },
];
