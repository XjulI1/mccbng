import { getQuery, getRouterParam, readBody, type RequestEvent } from 'nuxt/server'
import { z, type ZodType } from 'zod'
import { badRequest } from './errors'

export const parseBody = async <S extends ZodType>(event: RequestEvent, schema: S): Promise<z.output<S>> => {
  let body: unknown
  try {
    body = await readBody(event)
  } catch {
    throw badRequest('Invalid JSON body')
  }
  return schema.parse(body ?? {})
}

// Nombres reçus en chaîne depuis l'URL ou le JSON ; rejette NaN.
const toNumber = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v)
export const numeric = z.preprocess(toNumber, z.number())
export const numericInt = (min: number, max: number) => z.preprocess(toNumber, z.number().int().min(min).max(max))
export const numericMin = (min: number) => z.preprocess(toNumber, z.number().min(min))
export const numericBetween = (min: number, max: number) => z.preprocess(toNumber, z.number().min(min).max(max))
export const optionalId = z.preprocess(v => (v === 0 || v === '0' || v === '' ? null : toNumber(v)), z.number().int().positive().nullable())
export const numericOneOf = <T extends number>(...values: [T, T, ...T[]]) =>
  z.preprocess(toNumber, z.union(values.map(v => z.literal(v)) as unknown as [z.ZodLiteral<T>, z.ZodLiteral<T>]))
export const boolish = z.union([z.boolean(), z.literal(0), z.literal(1)]).transform(v => Boolean(v))

export const idParam = (event: RequestEvent, name = 'id'): number => {
  const raw = getRouterParam(event, name, { decode: true })
  const id = Number(raw)
  if (!raw || !Number.isInteger(id)) throw badRequest(`Invalid ${name}`)
  return id
}

export const queryNumber = (event: RequestEvent, name: string): number | undefined => {
  const raw = getQuery(event)[name]
  if (raw === undefined || raw === '' ) return undefined
  const value = Number(Array.isArray(raw) ? raw[0] : raw)
  if (!Number.isFinite(value)) throw badRequest(`Invalid ${name}`)
  return value
}

export const queryString = (event: RequestEvent, name: string): string | undefined => {
  const raw = getQuery(event)[name]
  if (raw === undefined) return undefined
  return String(Array.isArray(raw) ? raw[0] : raw)
}
