import { z } from 'zod'
import { errorResponse } from '@/lib/api-response'
import { runWebAuditPipeline, checkRateLimit } from '@/server/web-audit/pipeline'
import { getEvidenceProvider } from '@/server/web-audit/providers'

const requestSchema = z.object({
  answer: z
    .string()
    .min(1, 'Answer must not be empty.')
    .max(50000, 'Answer exceeds maximum allowed length of 50,000 characters.'),
  options: z
    .object({
      maxClaims: z.number().int().min(1).max(20).optional(),
      maxSourcesPerClaim: z.number().int().min(1).max(10).optional(),
      recencyDays: z.number().int().min(1).max(3650).optional(),
    })
    .optional(),
})

export async function GET() {
  const { isMock, provider } = getEvidenceProvider()
  return Response.json({
    isMock,
    provider: isMock ? 'mock' : provider.name,
  })
}

export async function POST(request: Request) {
  // Rate limiting check
  const ip = request.headers.get('x-forwarded-for') || 'default-client'
  if (!checkRateLimit(ip)) {
    return errorResponse(
      429,
      'RATE_LIMITED',
      'Too many requests. Please wait a moment before running another audit.'
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(400, 'INVALID_JSON', 'Request body must be valid JSON.')
  }

  const parseResult = requestSchema.safeParse(body)
  if (!parseResult.success) {
    return errorResponse(
      400,
      'INVALID_INPUT',
      'Invalid request parameters.',
      parseResult.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    )
  }

  const { answer, options } = parseResult.data

  try {
    const auditResult = await runWebAuditPipeline(answer, options)
    return Response.json(auditResult)
  } catch (err) {
    console.error('Web audit pipeline failed:', err)
    const message = err instanceof Error ? err.message : 'The web audit could not be completed.'
    return errorResponse(500, 'WEB_AUDIT_ERROR', message)
  }
}
