// ProfilesRepo (PLAN §7.1, A22, A35, A42). Nickname checks run in the contract's order: validator,
// limit of 8, then the NOCASE unique rule.
import type { WallClock } from '@/engine/ports';
import { AppError } from '@/errors/codes';
import { validateNickname } from '@/features/profiles/nickname';
import type { LightThemeId, ThemePref } from '@/theme/types';
import { guard, type SqlDriver } from '../driver';
import type { NewProfile, Profile, ProfilePatch, ProfilesRepo, ProfileWriteResult, WriteQueue } from '../types';

export const MAX_PROFILES = 8;

export interface ProfileRow {
  id: number;
  nickname: string;
  colour: string;
  glyph: string;
  theme_pref: string;
  light_theme: string;
  sound_on: number;
  haptics_on: number;
  sort_order: number;
  created_at: number;
}

export const PROFILE_COLUMNS = `id, nickname, colour, glyph, theme_pref, light_theme, sound_on, haptics_on, sort_order, created_at`;

export function toProfile(r: ProfileRow): Profile {
  return {
    id: r.id,
    nickname: r.nickname,
    colour: r.colour,
    glyph: r.glyph,
    themePref: r.theme_pref as ThemePref,
    lightTheme: r.light_theme as LightThemeId,
    soundOn: r.sound_on === 1,
    hapticsOn: r.haptics_on === 1,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
  };
}

export function createProfilesRepo(db: SqlDriver, queue: WriteQueue, wallClock: WallClock): ProfilesRepo {
  const load = async (id: number): Promise<Profile | null> => {
    const row = await db.get<ProfileRow>(`SELECT ${PROFILE_COLUMNS} FROM profile WHERE id = ?`, [id]);
    return row ? toProfile(row) : null;
  };

  /** True if another profile (not `exceptId`) already uses this nickname, ignoring ASCII case. */
  const nicknameTaken = async (nickname: string, exceptId: number): Promise<boolean> => {
    const row = await db.get<{ id: number }>(
      `SELECT id FROM profile WHERE nickname = ? COLLATE NOCASE AND id <> ? LIMIT 1`,
      [nickname, exceptId],
    );
    return row !== null;
  };

  return {
    list: () =>
      guard(async () =>
        (await db.all<ProfileRow>(`SELECT ${PROFILE_COLUMNS} FROM profile ORDER BY sort_order, id`)).map(toProfile),
      ),

    get: (id) => guard(() => load(id)),

    create: (input: NewProfile): Promise<ProfileWriteResult> => {
      const checked = validateNickname(input.nickname);
      if (!checked.ok) return Promise.resolve({ ok: false, reason: checked.reason });
      const nickname = checked.value;
      return queue.enqueue(async (): Promise<ProfileWriteResult> => {
        const count = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM profile`);
        if ((count?.n ?? 0) >= MAX_PROFILES) return { ok: false, reason: 'limit' };
        if (await nicknameTaken(nickname, -1)) return { ok: false, reason: 'duplicate' };
        const res = await db.run(
          `INSERT INTO profile (nickname, colour, glyph, created_at) VALUES (?, ?, ?, ?)`,
          [nickname, input.colour, input.glyph, wallClock.now()],
        );
        const profile = await load(res.lastInsertRowId);
        if (!profile) return { ok: false, reason: 'duplicate' };
        return { ok: true, profile };
      });
    },

    update: (id: number, patch: ProfilePatch): Promise<ProfileWriteResult> => {
      let nickname: string | undefined;
      if (patch.nickname !== undefined) {
        const checked = validateNickname(patch.nickname);
        if (!checked.ok) {
          // An unknown id still reports DB_INTEGRITY first.
          return queue.enqueue(async (): Promise<ProfileWriteResult> => {
            if (!(await load(id))) throw new AppError('DB_INTEGRITY');
            return { ok: false, reason: checked.reason };
          });
        }
        nickname = checked.value;
      }
      return queue.enqueue(async (): Promise<ProfileWriteResult> => {
        const current = await load(id);
        if (!current) throw new AppError('DB_INTEGRITY');
        if (nickname !== undefined && nickname !== current.nickname && (await nicknameTaken(nickname, id))) {
          return { ok: false, reason: 'duplicate' };
        }
        const next = { ...current, ...patch, nickname: nickname ?? current.nickname };
        await db.run(
          `UPDATE profile SET nickname = ?, colour = ?, glyph = ?, theme_pref = ?, light_theme = ?,
                  sound_on = ?, haptics_on = ?, sort_order = ? WHERE id = ?`,
          [
            next.nickname,
            next.colour,
            next.glyph,
            next.themePref,
            next.lightTheme,
            next.soundOn ? 1 : 0,
            next.hapticsOn ? 1 : 0,
            next.sortOrder,
            id,
          ],
        );
        const profile = await load(id);
        return profile ? { ok: true, profile } : { ok: false, reason: 'duplicate' };
      });
    },

    remove: (id) => queue.enqueue(async () => void (await db.run(`DELETE FROM profile WHERE id = ?`, [id]))),
  };
}
