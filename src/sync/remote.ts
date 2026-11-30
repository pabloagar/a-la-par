import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Measure } from '../data/db'

/**
 * Conexión con Supabase, sólo para lo que se comparte con el grupo.
 * Si la app no está configurada, todo lo de grupos simplemente no aparece.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const groupsEnabled = supabase !== null

export interface GroupItem {
  name: string
  measure: Measure
  sets: number
  reps: number
  perDumbbell?: boolean
}

export interface Member {
  user_id: string
  joined_at: string
  profiles: { name: string; streak: number; this_week: number; goal_per_week: number | null } | null
}

export interface Group {
  id: string
  name: string
  invite_code: string
  created_at: string
  group_members: Member[]
}

export interface GroupRoutine {
  id: string
  group_id: string
  name: string
  items: GroupItem[]
  archived: boolean
  updated_at: string
}

export interface GroupSession {
  id: string
  group_id: string
  name: string
  started_by: string | null
  started_at: string
  shared_clock: boolean
  clock: unknown
  clock_state: unknown
  updated_at: string
}

export interface Progress {
  session_id: string
  user_id: string
  exercise: string
  position: number
  done: number
  total: number
  last_set: string | null
  finished: boolean
  updated_at: string
  profiles?: { name: string } | null
}

/** Un entrenamiento del grupo sigue "activo" durante 4 horas desde que alguien lo empezó. */
export const SESSION_WINDOW_MS = 4 * 60 * 60 * 1000

function client() {
  if (!supabase) throw new Error('Los grupos no están configurados')
  return supabase
}

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data
}

let signingIn: Promise<string> | null = null

/** Entra sin contraseña: Supabase crea un usuario anónimo ligado a este celular. */
export function ensureSignedIn(): Promise<string> {
  signingIn ??= (async () => {
    const sb = client()
    const { data } = await sb.auth.getSession()
    if (data.session) return data.session.user.id
    const result = await sb.auth.signInAnonymously()
    if (result.error || !result.data.user) {
      signingIn = null
      throw new Error(result.error?.message ?? 'No se pudo entrar')
    }
    return result.data.user.id
  })().catch((e) => {
    signingIn = null
    throw e
  })
  return signingIn
}

export async function myUserId() {
  return ensureSignedIn()
}

export async function upsertProfile(fields: { name: string; goal_per_week: number | null; this_week: number; streak: number }) {
  const id = await ensureSignedIn()
  check(await client().from('profiles').upsert({ id, ...fields, updated_at: new Date().toISOString() }))
}

export async function listGroups(): Promise<Group[]> {
  await ensureSignedIn()
  const data = check(
    await client()
      .from('groups')
      .select('id, name, invite_code, created_at, group_members(user_id, joined_at, profiles(name, streak, this_week, goal_per_week))')
      .order('created_at')
  )
  return (data ?? []) as unknown as Group[]
}

export async function createGroup(name: string): Promise<{ id: string; invite_code: string }> {
  await ensureSignedIn()
  return check(await client().rpc('create_group', { group_name: name.trim() })) as { id: string; invite_code: string }
}

export async function peekGroup(code: string) {
  await ensureSignedIn()
  const rows = check(await client().rpc('peek_group', { code })) as Array<{ group_id: string; group_name: string; member_names: string[] }>
  return rows?.[0] ?? null
}

export async function joinGroup(code: string): Promise<string> {
  await ensureSignedIn()
  return check(await client().rpc('join_group', { code })) as string
}

export async function leaveGroup(groupId: string) {
  const id = await ensureSignedIn()
  check(await client().from('group_members').delete().eq('group_id', groupId).eq('user_id', id))
}

export async function renameGroup(groupId: string, name: string) {
  check(await client().from('groups').update({ name: name.trim() }).eq('id', groupId))
}

export async function listGroupRoutines(groupId?: string): Promise<GroupRoutine[]> {
  await ensureSignedIn()
  let query = client().from('group_routines').select('*').eq('archived', false).order('updated_at', { ascending: false })
  if (groupId) query = query.eq('group_id', groupId)
  return (check(await query) ?? []) as GroupRoutine[]
}

export async function getGroupRoutine(id: string): Promise<GroupRoutine | null> {
  await ensureSignedIn()
  return check(await client().from('group_routines').select('*').eq('id', id).maybeSingle()) as GroupRoutine | null
}

export async function saveGroupRoutine(routine: { id?: string; group_id: string; name: string; items: GroupItem[] }) {
  await ensureSignedIn()
  const row = { ...routine, updated_at: new Date().toISOString() }
  check(await client().from('group_routines').upsert(row))
}

export async function archiveGroupRoutine(id: string) {
  check(await client().from('group_routines').update({ archived: true }).eq('id', id))
}

/** El entrenamiento que el grupo tiene en curso, si alguien empezó hace poco. */
export async function activeSession(groupId: string): Promise<GroupSession | null> {
  await ensureSignedIn()
  const since = new Date(Date.now() - SESSION_WINDOW_MS).toISOString()
  const data = check(
    await client()
      .from('group_sessions')
      .select('*')
      .eq('group_id', groupId)
      .gte('started_at', since)
      .order('started_at', { ascending: false })
      .limit(1)
  )
  return (data?.[0] as GroupSession | undefined) ?? null
}

export async function activeSessions(): Promise<GroupSession[]> {
  await ensureSignedIn()
  const since = new Date(Date.now() - SESSION_WINDOW_MS).toISOString()
  return (check(await client().from('group_sessions').select('*').gte('started_at', since).order('started_at', { ascending: false })) ??
    []) as GroupSession[]
}

/** Se une al entrenamiento en curso del grupo, o empieza uno nuevo. */
export async function startOrJoinSession(
  groupId: string,
  name: string,
  shared?: { clock: unknown; clock_state: unknown } | null
): Promise<GroupSession> {
  const current = await activeSession(groupId)
  if (current) return current
  const row = { group_id: groupId, name, shared_clock: Boolean(shared), clock: shared?.clock ?? null, clock_state: shared?.clock_state ?? null }
  return check(await client().from('group_sessions').insert(row).select().single()) as GroupSession
}

export async function getSession(id: string): Promise<GroupSession | null> {
  await ensureSignedIn()
  return check(await client().from('group_sessions').select('*').eq('id', id).maybeSingle()) as GroupSession | null
}

export async function listProgress(sessionId: string): Promise<Progress[]> {
  await ensureSignedIn()
  return (check(await client().from('session_progress').select('*, profiles(name)').eq('session_id', sessionId)) ?? []) as Progress[]
}

/** updated_at de cada fila = cuándo marcaste la última serie de ese ejercicio. */
export async function upsertProgress(rows: Array<Omit<Progress, 'user_id' | 'profiles'>>) {
  const user_id = await ensureSignedIn()
  if (rows.length === 0) return
  check(await client().from('session_progress').upsert(rows.map((r) => ({ ...r, user_id }))))
}

export async function deleteProgress(sessionId: string, exercise: string) {
  const user_id = await ensureSignedIn()
  check(await client().from('session_progress').delete().eq('session_id', sessionId).eq('user_id', user_id).eq('exercise', exercise))
}

export function inviteLink(code: string) {
  return `${location.origin}${location.pathname}#/unirse/${code}`
}
